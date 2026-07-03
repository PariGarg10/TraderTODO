import { OrderSide, OrderStatus, OrderType, Prisma } from '@prisma/client';
import { prisma } from '../db/client';
import { matchingEngine } from '../engine/matchingEngine';
import { BookOrder, BookTrade } from '../engine/types';
import { priceFeed } from '../marketdata/priceSimulator';
import { getWsHub } from '../ws/hub';
import { getPrice } from '../cache/redis';

function toBookOrder(row: {
  id: string;
  userId: string;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  price: Prisma.Decimal | null;
  quantity: number;
  filledQuantity: number;
  status: OrderStatus;
  createdAt: Date;
}): BookOrder {
  return {
    id: row.id,
    userId: row.userId,
    symbol: row.symbol,
    side: row.side,
    type: row.type,
    price: row.price !== null ? Number(row.price) : null,
    quantity: row.quantity,
    filledQuantity: row.filledQuantity,
    status: row.status,
    createdAt: row.createdAt.getTime(),
  };
}

export async function restoreOrderBooks(): Promise<void> {
  const openOrders = await prisma.order.findMany({
    where: { status: { in: ['OPEN', 'PARTIALLY_FILLED'] } },
    orderBy: { createdAt: 'asc' },
  });

  for (const row of openOrders) {
    const remaining = row.quantity - row.filledQuantity;
    if (remaining <= 0) continue;
    const book = matchingEngine.getBook(row.symbol);
    book.restoreOrder(toBookOrder(row));
  }
}

export async function placeOrder(
  userId: string,
  input: {
    symbol: string;
    side: OrderSide;
    type: OrderType;
    price?: number;
    quantity: number;
  },
) {
  const symbol = input.symbol.toUpperCase();
  const ticker = await prisma.ticker.findUnique({ where: { symbol } });
  if (!ticker) throw new Error('Unknown symbol');

  if (input.quantity <= 0) throw new Error('Quantity must be positive');
  if (input.type === 'LIMIT' && (input.price === undefined || input.price <= 0)) {
    throw new Error('Limit orders require a positive price');
  }

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const cash = Number(user.cashBalance);

  // Pre-check cash for buys
  if (input.side === 'BUY') {
    const estPrice =
      input.type === 'MARKET'
        ? (priceFeed.getPrice(symbol) ?? Number(ticker.lastPrice))
        : input.price!;
    if (cash < estPrice * input.quantity) {
      throw new Error('Insufficient cash');
    }
  }

  // Pre-check holdings for sells
  if (input.side === 'SELL') {
    const holding = await prisma.holding.findUnique({
      where: { userId_symbol: { userId, symbol } },
    });
    if (!holding || holding.quantity < input.quantity) {
      throw new Error('Insufficient shares');
    }
  }

  const dbOrder = await prisma.order.create({
    data: {
      userId,
      symbol,
      side: input.side,
      type: input.type,
      price: input.type === 'LIMIT' ? input.price : null,
      quantity: input.quantity,
    },
  });

  const bookOrder = toBookOrder(dbOrder);
  const { trades, order: matched } = matchingEngine.matchOrder(bookOrder);

  const affectedUserIds = new Set<string>([userId]);

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: dbOrder.id },
      data: {
        filledQuantity: matched.filledQuantity,
        status: matched.status,
      },
    });

    for (const trade of trades) {
      await persistTrade(tx, trade, dbOrder.id, affectedUserIds);
    }
  });

  for (const trade of trades) {
    priceFeed.onTrade(trade.symbol, trade.price);
  }

  const hub = getWsHub();
  hub.broadcastOrderBook(symbol);

  if (trades.length > 0) {
    const tradePayload = trades.map((t) => ({
      id: t.id,
      buyOrderId: t.buyOrderId,
      sellOrderId: t.sellOrderId,
      symbol: t.symbol,
      price: t.price,
      quantity: t.quantity,
      executedAt: t.executedAt,
    }));

    for (const uid of affectedUserIds) {
      hub.sendToUser(uid, {
        type: 'order:filled',
        payload: { orderId: dbOrder.id, trades: tradePayload },
      });
      await broadcastPortfolio(uid);
    }
  } else {
    await broadcastPortfolio(userId);
  }

  const updated = await prisma.order.findUniqueOrThrow({ where: { id: dbOrder.id } });
  return updated;
}

async function persistTrade(
  tx: Prisma.TransactionClient,
  trade: BookTrade,
  incomingOrderId: string,
  affectedUserIds: Set<string>,
): Promise<void> {
  await tx.trade.create({
    data: {
      id: trade.id,
      buyOrderId: trade.buyOrderId,
      sellOrderId: trade.sellOrderId,
      symbol: trade.symbol,
      price: trade.price,
      quantity: trade.quantity,
      executedAt: new Date(trade.executedAt),
    },
  });

  for (const orderId of [trade.buyOrderId, trade.sellOrderId]) {
    if (orderId === incomingOrderId) continue;

    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    const newFilled = order.filledQuantity + trade.quantity;
    await tx.order.update({
      where: { id: orderId },
      data: {
        filledQuantity: newFilled,
        status: newFilled >= order.quantity ? 'FILLED' : 'PARTIALLY_FILLED',
      },
    });
  }

  const buyOrder = await tx.order.findUniqueOrThrow({ where: { id: trade.buyOrderId } });
  const sellOrder = await tx.order.findUniqueOrThrow({ where: { id: trade.sellOrderId } });

  affectedUserIds.add(buyOrder.userId);
  affectedUserIds.add(sellOrder.userId);

  const cost = trade.price * trade.quantity;

  await tx.user.update({
    where: { id: buyOrder.userId },
    data: { cashBalance: { decrement: cost } },
  });

  await tx.user.update({
    where: { id: sellOrder.userId },
    data: { cashBalance: { increment: cost } },
  });

  await upsertHolding(tx, buyOrder.userId, trade.symbol, trade.quantity, trade.price, 'BUY');
  await upsertHolding(tx, sellOrder.userId, trade.symbol, trade.quantity, trade.price, 'SELL');
}

async function upsertHolding(
  tx: Prisma.TransactionClient,
  userId: string,
  symbol: string,
  quantity: number,
  price: number,
  side: 'BUY' | 'SELL',
): Promise<void> {
  const existing = await tx.holding.findUnique({
    where: { userId_symbol: { userId, symbol } },
  });

  if (side === 'BUY') {
    if (existing) {
      const totalQty = existing.quantity + quantity;
      const avgPrice =
        (Number(existing.avgPrice) * existing.quantity + price * quantity) / totalQty;
      await tx.holding.update({
        where: { id: existing.id },
        data: { quantity: totalQty, avgPrice },
      });
    } else {
      await tx.holding.create({
        data: { userId, symbol, quantity, avgPrice: price },
      });
    }
  } else {
    if (!existing) return;
    const newQty = existing.quantity - quantity;
    if (newQty <= 0) {
      await tx.holding.delete({ where: { id: existing.id } });
    } else {
      await tx.holding.update({
        where: { id: existing.id },
        data: { quantity: newQty },
      });
    }
  }
}

export async function cancelOrder(userId: string, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
  });
  if (!order) throw new Error('Order not found');
  if (!['OPEN', 'PARTIALLY_FILLED'].includes(order.status)) {
    throw new Error('Order cannot be cancelled');
  }

  const removed = matchingEngine.cancelOrder(order.symbol, orderId);
  if (!removed) {
    // Order may not be in book if fully unmatched — still cancel in DB
  }

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: { status: 'CANCELLED' },
  });

  getWsHub().broadcastOrderBook(order.symbol);
  return updated;
}

export async function broadcastPortfolio(userId: string): Promise<void> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { holdings: true },
  });

  getWsHub().sendToUser(userId, {
    type: 'portfolio:update',
    payload: {
      userId,
      cashBalance: Number(user.cashBalance),
      holdings: user.holdings.map((h) => ({
        symbol: h.symbol,
        quantity: h.quantity,
        avgPrice: Number(h.avgPrice),
      })),
    },
  });
}

export async function getPortfolio(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: {
      holdings: { include: { ticker: true } },
      orders: {
        where: { status: { in: ['OPEN', 'PARTIALLY_FILLED'] } },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  const holdings = await Promise.all(
    user.holdings.map(async (h) => {
      const cached = await getPrice(h.symbol);
      const currentPrice = cached?.price ?? Number(h.ticker.lastPrice);
      const avgPrice = Number(h.avgPrice);
      const unrealizedPnL = (currentPrice - avgPrice) * h.quantity;
      return {
        symbol: h.symbol,
        quantity: h.quantity,
        avgPrice,
        currentPrice,
        unrealizedPnL,
      };
    }),
  );

  const totalUnrealizedPnL = holdings.reduce((sum, h) => sum + h.unrealizedPnL, 0);

  return {
    cashBalance: Number(user.cashBalance),
    holdings,
    openOrders: user.orders.map((o) => ({
      id: o.id,
      symbol: o.symbol,
      side: o.side,
      type: o.type,
      price: o.price !== null ? Number(o.price) : null,
      quantity: o.quantity,
      filledQuantity: o.filledQuantity,
      status: o.status,
      createdAt: o.createdAt,
    })),
    totalUnrealizedPnL,
  };
}

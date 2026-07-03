import { randomUUID } from 'crypto';
import { BinaryHeap } from './binaryHeap';
import {
  BookOrder,
  BookTrade,
  MatchResult,
  remainingQuantity,
} from './types';

/** Buy-side max-heap: highest price first; ties broken by earliest timestamp. */
function compareBuyOrders(a: BookOrder, b: BookOrder): number {
  const priceA = a.price ?? 0;
  const priceB = b.price ?? 0;
  if (priceA !== priceB) return priceB - priceA; // max-heap via min-heap inversion
  return a.createdAt - b.createdAt;
}

/** Sell-side min-heap: lowest price first; ties broken by earliest timestamp. */
function compareSellOrders(a: BookOrder, b: BookOrder): number {
  const priceA = a.price ?? Number.MAX_SAFE_INTEGER;
  const priceB = b.price ?? Number.MAX_SAFE_INTEGER;
  if (priceA !== priceB) return priceA - priceB;
  return a.createdAt - b.createdAt;
}

export interface OrderBookSnapshot {
  symbol: string;
  bestBid: number | null;
  bestAsk: number | null;
  bids: { price: number; quantity: number }[];
  asks: { price: number; quantity: number }[];
}

/**
 * One order book per ticker symbol.
 * Maintains separate buy and sell heaps with price-time priority.
 */
export class OrderBook {
  readonly symbol: string;
  private buys: BinaryHeap<BookOrder>;
  private sells: BinaryHeap<BookOrder>;

  constructor(symbol: string) {
    this.symbol = symbol;
    this.buys = new BinaryHeap((o) => o.id, compareBuyOrders);
    this.sells = new BinaryHeap((o) => o.id, compareSellOrders);
  }

  matchOrder(incoming: BookOrder): MatchResult {
    const order: BookOrder = { ...incoming };
    const trades: BookTrade[] = [];

    if (order.side === 'BUY') {
      this.matchBuy(order, trades);
    } else {
      this.matchSell(order, trades);
    }

    const remaining = remainingQuantity(order);

    if (remaining > 0) {
      if (order.type === 'MARKET') {
        order.status = order.filledQuantity > 0 ? 'PARTIALLY_FILLED' : 'CANCELLED';
      } else {
        order.status = order.filledQuantity > 0 ? 'PARTIALLY_FILLED' : 'OPEN';
        if (order.side === 'BUY') {
          this.buys.insert({ ...order });
        } else {
          this.sells.insert({ ...order });
        }
      }
    } else {
      order.status = 'FILLED';
    }

    return { trades, order };
  }

  cancelOrder(orderId: string): BookOrder | undefined {
    const removed = this.buys.remove(orderId) ?? this.sells.remove(orderId);
    if (removed) {
      removed.status = 'CANCELLED';
      return removed;
    }
    return undefined;
  }

  /** Re-insert a partially filled or open resting order (startup recovery). */
  restoreOrder(order: BookOrder): void {
    if (remainingQuantity(order) <= 0) return;
    if (order.side === 'BUY') {
      this.buys.insert({ ...order });
    } else {
      this.sells.insert({ ...order });
    }
  }

  getSnapshot(depth = 5): OrderBookSnapshot {
    const bidOrders = this.buys
      .toArray()
      .filter((o) => remainingQuantity(o) > 0)
      .sort(compareBuyOrders);
    const askOrders = this.sells
      .toArray()
      .filter((o) => remainingQuantity(o) > 0)
      .sort(compareSellOrders);

    const aggregate = (orders: BookOrder[]) => {
      const levels = new Map<number, number>();
      for (const o of orders) {
        const price = o.price!;
        levels.set(price, (levels.get(price) ?? 0) + remainingQuantity(o));
      }
      return [...levels.entries()]
        .map(([price, quantity]) => ({ price, quantity }))
        .slice(0, depth);
    };

    const bids = aggregate(bidOrders);
    const asks = aggregate(askOrders);

    return {
      symbol: this.symbol,
      bestBid: bids[0]?.price ?? null,
      bestAsk: asks[0]?.price ?? null,
      bids,
      asks,
    };
  }

  private matchBuy(buyOrder: BookOrder, trades: BookTrade[]): void {
    while (remainingQuantity(buyOrder) > 0) {
      const bestSell = this.sells.peek();
      if (!bestSell) break;

      const sellPrice = bestSell.price!;
      if (buyOrder.type === 'LIMIT' && sellPrice > (buyOrder.price ?? 0)) break;

      this.executeMatch(buyOrder, bestSell, trades, 'sell');
    }
  }

  private matchSell(sellOrder: BookOrder, trades: BookTrade[]): void {
    while (remainingQuantity(sellOrder) > 0) {
      const bestBuy = this.buys.peek();
      if (!bestBuy) break;

      const buyPrice = bestBuy.price ?? 0;
      if (sellOrder.type === 'LIMIT' && buyPrice < (sellOrder.price ?? 0)) break;

      this.executeMatch(bestBuy, sellOrder, trades, 'buy');
    }
  }

  private executeMatch(
    buyOrder: BookOrder,
    sellOrder: BookOrder,
    trades: BookTrade[],
    restingSide: 'buy' | 'sell',
  ): void {
    const fillQty = Math.min(remainingQuantity(buyOrder), remainingQuantity(sellOrder));
    const price = restingSide === 'sell' ? sellOrder.price! : buyOrder.price!;

    buyOrder.filledQuantity += fillQty;
    sellOrder.filledQuantity += fillQty;

    trades.push({
      id: randomUUID(),
      buyOrderId: buyOrder.id,
      sellOrderId: sellOrder.id,
      symbol: this.symbol,
      price,
      quantity: fillQty,
      executedAt: Date.now(),
    });

    if (remainingQuantity(sellOrder) === 0) {
      if (restingSide === 'sell') this.sells.extractTop();
      sellOrder.status = 'FILLED';
    }

    if (remainingQuantity(buyOrder) === 0) {
      if (restingSide === 'buy') this.buys.extractTop();
      buyOrder.status = 'FILLED';
    }
  }
}

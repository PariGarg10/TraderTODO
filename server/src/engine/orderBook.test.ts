import { OrderBook } from './orderBook';
import { BookOrder } from './types';

let orderSeq = 0;

function makeOrder(overrides: Partial<BookOrder> & Pick<BookOrder, 'side' | 'price' | 'quantity'>): BookOrder {
  orderSeq += 1;
  return {
    id: overrides.id ?? `order-${orderSeq}`,
    userId: overrides.userId ?? 'user-1',
    symbol: overrides.symbol ?? 'AAPL',
    side: overrides.side,
    type: overrides.type ?? 'LIMIT',
    price: overrides.price,
    quantity: overrides.quantity,
    filledQuantity: overrides.filledQuantity ?? 0,
    status: overrides.status ?? 'OPEN',
    createdAt: overrides.createdAt ?? Date.now() + orderSeq,
  };
}

describe('OrderBook', () => {
  let book: OrderBook;

  beforeEach(() => {
    orderSeq = 0;
    book = new OrderBook('AAPL');
  });

  test('exact match — buy fully fills resting sell', () => {
    const sell = makeOrder({ id: 'sell-1', side: 'SELL', price: 100, quantity: 10, createdAt: 1000 });
    book.matchOrder(sell);

    const buy = makeOrder({ id: 'buy-1', side: 'BUY', price: 100, quantity: 10, createdAt: 2000 });
    const { trades, order } = book.matchOrder(buy);

    expect(trades).toHaveLength(1);
    expect(trades[0].price).toBe(100);
    expect(trades[0].quantity).toBe(10);
    expect(order.status).toBe('FILLED');
    expect(order.filledQuantity).toBe(10);

    const snapshot = book.getSnapshot();
    expect(snapshot.bestBid).toBeNull();
    expect(snapshot.bestAsk).toBeNull();
  });

  test('partial match — incoming buy larger than resting sell', () => {
    book.matchOrder(makeOrder({ side: 'SELL', price: 100, quantity: 5, createdAt: 1000 }));

    const { trades, order } = book.matchOrder(
      makeOrder({ side: 'BUY', price: 100, quantity: 10, createdAt: 2000 }),
    );

    expect(trades).toHaveLength(1);
    expect(trades[0].quantity).toBe(5);
    expect(order.status).toBe('PARTIALLY_FILLED');
    expect(order.filledQuantity).toBe(5);

    const snapshot = book.getSnapshot();
    expect(snapshot.bestBid).toBe(100);
    expect(snapshot.bids[0].quantity).toBe(5);
  });

  test('price-time priority — higher buy price wins; same price earlier timestamp wins', () => {
    book.matchOrder(makeOrder({ id: 'buy-same-late', side: 'BUY', price: 100, quantity: 3, createdAt: 4000 }));
    book.matchOrder(makeOrder({ id: 'buy-same-early', side: 'BUY', price: 100, quantity: 3, createdAt: 3000 }));
    book.matchOrder(makeOrder({ id: 'buy-high', side: 'BUY', price: 101, quantity: 5, createdAt: 2000 }));

    const snapshot = book.getSnapshot();
    expect(snapshot.bestBid).toBe(101);

    // Incoming sell at 100 matches highest bid first, then earliest at same price level
    const { trades } = book.matchOrder(
      makeOrder({ id: 'incoming-sell', side: 'SELL', price: 100, quantity: 7, createdAt: 5000 }),
    );

    expect(trades).toHaveLength(2);
    expect(trades[0].buyOrderId).toBe('buy-high');
    expect(trades[0].quantity).toBe(5);
    expect(trades[1].buyOrderId).toBe('buy-same-early');
    expect(trades[1].quantity).toBe(2);
  });

  test('order rests when no match — buy below best ask', () => {
    book.matchOrder(makeOrder({ side: 'SELL', price: 105, quantity: 10, createdAt: 1000 }));

    const { trades, order } = book.matchOrder(
      makeOrder({ side: 'BUY', price: 100, quantity: 10, createdAt: 2000 }),
    );

    expect(trades).toHaveLength(0);
    expect(order.status).toBe('OPEN');
    expect(book.getSnapshot().bestBid).toBe(100);
    expect(book.getSnapshot().bestAsk).toBe(105);
  });

  test('cancellation removes order from heap', () => {
    const resting = makeOrder({ id: 'resting-buy', side: 'BUY', price: 100, quantity: 10, createdAt: 1000 });
    book.matchOrder(resting);

    expect(book.getSnapshot().bestBid).toBe(100);

    const cancelled = book.cancelOrder('resting-buy');
    expect(cancelled?.status).toBe('CANCELLED');
    expect(book.getSnapshot().bestBid).toBeNull();
  });

  test('multi-fill — one large buy matches several smaller sells', () => {
    book.matchOrder(makeOrder({ id: 's1', side: 'SELL', price: 100, quantity: 3, createdAt: 1000 }));
    book.matchOrder(makeOrder({ id: 's2', side: 'SELL', price: 100, quantity: 4, createdAt: 2000 }));
    book.matchOrder(makeOrder({ id: 's3', side: 'SELL', price: 101, quantity: 5, createdAt: 3000 }));

    const { trades, order } = book.matchOrder(
      makeOrder({ id: 'big-buy', side: 'BUY', price: 101, quantity: 10, createdAt: 4000 }),
    );

    expect(trades).toHaveLength(3);
    expect(trades[0].sellOrderId).toBe('s1');
    expect(trades[0].quantity).toBe(3);
    expect(trades[1].sellOrderId).toBe('s2');
    expect(trades[1].quantity).toBe(4);
    expect(trades[2].sellOrderId).toBe('s3');
    expect(trades[2].quantity).toBe(3);
    expect(order.status).toBe('FILLED');
    expect(order.filledQuantity).toBe(10);
  });

  test('market buy matches all available sells; unfilled remainder cancelled', () => {
    book.matchOrder(makeOrder({ side: 'SELL', price: 100, quantity: 5, createdAt: 1000 }));

    const { trades, order } = book.matchOrder(
      makeOrder({ side: 'BUY', type: 'MARKET', price: null, quantity: 10, createdAt: 2000 }),
    );

    expect(trades).toHaveLength(1);
    expect(trades[0].quantity).toBe(5);
    expect(order.status).toBe('PARTIALLY_FILLED');
    expect(order.filledQuantity).toBe(5);
    expect(book.getSnapshot().bestAsk).toBeNull();
  });

  test('market sell with no bids is cancelled', () => {
    const { trades, order } = book.matchOrder(
      makeOrder({ side: 'SELL', type: 'MARKET', price: null, quantity: 5, createdAt: 1000 }),
    );

    expect(trades).toHaveLength(0);
    expect(order.status).toBe('CANCELLED');
  });
});

describe('BinaryHeap remove', () => {
  test('remove by id maintains heap property', () => {
    const book = new OrderBook('TEST');
    book.matchOrder(makeOrder({ id: 'a', side: 'BUY', price: 100, quantity: 1, createdAt: 1 }));
    book.matchOrder(makeOrder({ id: 'b', side: 'BUY', price: 102, quantity: 1, createdAt: 2 }));
    book.matchOrder(makeOrder({ id: 'c', side: 'BUY', price: 101, quantity: 1, createdAt: 3 }));

    book.cancelOrder('b');
    expect(book.getSnapshot().bestBid).toBe(101);
  });
});

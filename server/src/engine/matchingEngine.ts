import { OrderBook } from './orderBook';
import { BookOrder, BookTrade, MatchResult } from './types';

/** Registry of per-symbol order books. Pure logic — no database or network I/O. */
export class MatchingEngine {
  private books = new Map<string, OrderBook>();

  getBook(symbol: string): OrderBook {
    let book = this.books.get(symbol);
    if (!book) {
      book = new OrderBook(symbol);
      this.books.set(symbol, book);
    }
    return book;
  }

  matchOrder(order: BookOrder): MatchResult {
    return this.getBook(order.symbol).matchOrder(order);
  }

  cancelOrder(symbol: string, orderId: string): BookOrder | undefined {
    return this.getBook(symbol).cancelOrder(orderId);
  }

  getOrderBookSnapshot(symbol: string, depth = 5) {
    return this.getBook(symbol).getSnapshot(depth);
  }

  /** Called after a trade to update last price — used by market data layer. */
  onTrade(_trade: BookTrade): void {
    // Hook for price feed integration; engine itself is price-agnostic.
  }
}

export const matchingEngine = new MatchingEngine();

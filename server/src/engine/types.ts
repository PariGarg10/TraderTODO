export type OrderSide = 'BUY' | 'SELL';
export type OrderType = 'LIMIT' | 'MARKET';
export type OrderStatus = 'OPEN' | 'PARTIALLY_FILLED' | 'FILLED' | 'CANCELLED';

/** In-memory order representation used by the matching engine (no I/O). */
export interface BookOrder {
  id: string;
  userId: string;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  /** Limit price; null for market orders. */
  price: number | null;
  quantity: number;
  filledQuantity: number;
  status: OrderStatus;
  /** Unix ms — earlier timestamp wins at the same price level. */
  createdAt: number;
}

export interface BookTrade {
  id: string;
  buyOrderId: string;
  sellOrderId: string;
  symbol: string;
  price: number;
  quantity: number;
  executedAt: number;
}

export interface MatchResult {
  trades: BookTrade[];
  order: BookOrder;
}

export function remainingQuantity(order: BookOrder): number {
  return order.quantity - order.filledQuantity;
}

export function deriveStatus(order: BookOrder, resting: boolean): OrderStatus {
  const remaining = remainingQuantity(order);
  if (remaining === 0) return 'FILLED';
  if (order.filledQuantity > 0) return resting ? 'PARTIALLY_FILLED' : 'PARTIALLY_FILLED';
  return resting ? 'OPEN' : order.status;
}

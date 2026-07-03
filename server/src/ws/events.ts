/** WebSocket event contracts shared by server and client. */

// ── Server → Client ──────────────────────────────────────────────

export interface PriceUpdateEvent {
  type: 'price:update';
  payload: { symbol: string; price: number; timestamp: number };
}

export interface OrderBookDepthLevel {
  price: number;
  quantity: number;
}

export interface OrderBookUpdateEvent {
  type: 'orderbook:update';
  payload: {
    symbol: string;
    bestBid: number | null;
    bestAsk: number | null;
    depth: { bids: OrderBookDepthLevel[]; asks: OrderBookDepthLevel[] };
  };
}

export interface OrderFilledEvent {
  type: 'order:filled';
  payload: {
    orderId: string;
    trades: {
      id: string;
      buyOrderId: string;
      sellOrderId: string;
      symbol: string;
      price: number;
      quantity: number;
      executedAt: number;
    }[];
  };
}

export interface PortfolioUpdateEvent {
  type: 'portfolio:update';
  payload: {
    userId: string;
    cashBalance: number;
    holdings: { symbol: string; quantity: number; avgPrice: number }[];
  };
}

export type ServerEvent =
  | PriceUpdateEvent
  | OrderBookUpdateEvent
  | OrderFilledEvent
  | PortfolioUpdateEvent;

// ── Client → Server ──────────────────────────────────────────────

export interface SubscribeTickersEvent {
  type: 'subscribe:tickers';
  payload: string[];
}

export interface UnsubscribeTickersEvent {
  type: 'unsubscribe:tickers';
  payload: string[];
}

export type ClientEvent = SubscribeTickersEvent | UnsubscribeTickersEvent;

export type WsMessage = ServerEvent | ClientEvent;

export function parseClientEvent(raw: string): ClientEvent | null {
  try {
    const msg = JSON.parse(raw) as ClientEvent;
    if (msg.type === 'subscribe:tickers' || msg.type === 'unsubscribe:tickers') {
      return msg;
    }
    return null;
  } catch {
    return null;
  }
}

export function serializeServerEvent(event: ServerEvent): string {
  return JSON.stringify(event);
}

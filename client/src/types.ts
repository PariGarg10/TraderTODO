export interface PriceUpdateEvent {
  type: 'price:update';
  payload: { symbol: string; price: number; timestamp: number };
}

export interface OrderBookUpdateEvent {
  type: 'orderbook:update';
  payload: {
    symbol: string;
    bestBid: number | null;
    bestAsk: number | null;
    depth: { bids: { price: number; quantity: number }[]; asks: { price: number; quantity: number }[] };
  };
}

export interface OrderFilledEvent {
  type: 'order:filled';
  payload: {
    orderId: string;
    trades: {
      id: string;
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

export interface Ticker {
  symbol: string;
  name: string;
  lastPrice: number;
  timestamp: number;
}

export interface Holding {
  symbol: string;
  quantity: number;
  avgPrice: number;
  currentPrice: number;
  unrealizedPnL: number;
}

export interface OpenOrder {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  type: 'LIMIT' | 'MARKET';
  price: number | null;
  quantity: number;
  filledQuantity: number;
  status: string;
  createdAt: string;
}

export interface Portfolio {
  cashBalance: number;
  holdings: Holding[];
  openOrders: OpenOrder[];
  totalUnrealizedPnL: number;
}

export interface User {
  id: string;
  email: string;
  cashBalance: number;
}

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

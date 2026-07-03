/** Abstraction for price feeds — swap SimulatedPriceFeed for a real API later. */
export interface PriceUpdate {
  symbol: string;
  price: number;
  timestamp: number;
}

export interface PriceFeed {
  start(symbols: string[], initialPrices: Map<string, number>): Promise<void>;
  stop(): Promise<void>;
  /** Register callback for price ticks (simulator and live feeds). */
  onPriceUpdate(callback: (update: PriceUpdate) => void): void;
  /** Called when a trade executes to move last price immediately. */
  onTrade(symbol: string, price: number): void;
  getPrice(symbol: string): number | undefined;
}

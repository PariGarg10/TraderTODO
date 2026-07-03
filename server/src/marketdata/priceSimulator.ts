import { prisma } from '../db/client';
import { setPrice } from '../cache/redis';
import { PriceFeed, PriceUpdate } from './priceFeed';

/** Per-symbol volatility factor for random walk (fraction of price). */
const VOLATILITY: Record<string, number> = {
  TSLA: 0.003,
  NVDA: 0.0025,
  default: 0.001,
};

function gaussianNoise(): number {
  // Sum-of-uniforms approximation to normal (Irwin-Hall, n=6)
  let sum = 0;
  for (let i = 0; i < 6; i++) sum += Math.random();
  return (sum - 3) / 3;
}

export class SimulatedPriceFeed implements PriceFeed {
  private prices = new Map<string, number>();
  private callbacks: ((update: PriceUpdate) => void)[] = [];
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private symbols: string[] = [];

  onPriceUpdate(callback: (update: PriceUpdate) => void): void {
    this.callbacks.push(callback);
  }

  async start(symbols: string[], initialPrices: Map<string, number>): Promise<void> {
    this.symbols = symbols;
    for (const [symbol, price] of initialPrices) {
      this.prices.set(symbol, price);
      await setPrice(symbol, price, Date.now());
    }

    this.tickTimer = setInterval(() => this.tickAll(), 1500);
    this.flushTimer = setInterval(() => this.flushToDb(), 10_000);
  }

  async stop(): Promise<void> {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.flushTimer) clearInterval(this.flushTimer);
    await this.flushToDb();
  }

  onTrade(symbol: string, price: number): void {
    this.prices.set(symbol, price);
    this.emit(symbol, price);
  }

  getPrice(symbol: string): number | undefined {
    return this.prices.get(symbol);
  }

  private tickAll(): void {
    for (const symbol of this.symbols) {
      const current = this.prices.get(symbol);
      if (current === undefined) continue;

      const vol = VOLATILITY[symbol] ?? VOLATILITY.default;
      const delta = current * vol * gaussianNoise();
      const next = Math.max(0.01, current + delta);
      this.prices.set(symbol, next);
      this.emit(symbol, next);
    }
  }

  private emit(symbol: string, price: number): void {
    const update: PriceUpdate = { symbol, price, timestamp: Date.now() };
    setPrice(symbol, price, update.timestamp).catch(console.error);
    for (const cb of this.callbacks) cb(update);
  }

  private async flushToDb(): Promise<void> {
    const updates = [...this.prices.entries()];
    await Promise.all(
      updates.map(([symbol, price]) =>
        prisma.ticker.update({ where: { symbol }, data: { lastPrice: price } }),
      ),
    );
  }
}

export const priceFeed: PriceFeed = new SimulatedPriceFeed();

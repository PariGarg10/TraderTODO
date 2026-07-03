import { useCallback, useState } from 'react';
import type { Ticker } from '../types';

export function usePrices(initial: Ticker[] = []) {
  const [tickers, setTickers] = useState<Map<string, Ticker>>(() => {
    const m = new Map<string, Ticker>();
    for (const t of initial) m.set(t.symbol, t);
    return m;
  });
  const [baseline] = useState(() => {
    const m = new Map<string, number>();
    for (const t of initial) m.set(t.symbol, t.lastPrice);
    return m;
  });

  const updatePrice = useCallback((symbol: string, price: number, timestamp: number) => {
    setTickers((prev) => {
      const next = new Map(prev);
      const existing = next.get(symbol);
      next.set(symbol, {
        symbol,
        name: existing?.name ?? symbol,
        lastPrice: price,
        timestamp,
      });
      return next;
    });
  }, []);

  const seed = useCallback((list: Ticker[]) => {
    setTickers((prev) => {
      const next = new Map(prev);
      for (const t of list) next.set(t.symbol, t);
      return next;
    });
  }, []);

  const getChangePct = useCallback(
    (symbol: string) => {
      const current = tickers.get(symbol)?.lastPrice;
      const base = baseline.get(symbol);
      if (current === undefined || base === undefined || base === 0) return 0;
      return ((current - base) / base) * 100;
    },
    [tickers, baseline],
  );

  return { tickers, updatePrice, seed, getChangePct, list: [...tickers.values()].sort((a, b) => a.symbol.localeCompare(b.symbol)) };
}

import { useCallback, useState } from 'react';
import type { Portfolio } from '../types';

const empty: Portfolio = {
  cashBalance: 0,
  holdings: [],
  openOrders: [],
  totalUnrealizedPnL: 0,
};

export function usePortfolio() {
  const [portfolio, setPortfolio] = useState<Portfolio>(empty);

  const updateFromWs = useCallback(
    (payload: { cashBalance: number; holdings: { symbol: string; quantity: number; avgPrice: number }[] }) => {
      setPortfolio((prev) => ({
        ...prev,
        cashBalance: payload.cashBalance,
        holdings: prev.holdings.length
          ? prev.holdings.map((h) => {
              const updated = payload.holdings.find((x) => x.symbol === h.symbol);
              if (!updated) return h;
              return { ...h, quantity: updated.quantity, avgPrice: updated.avgPrice };
            })
          : payload.holdings.map((h) => ({
              ...h,
              currentPrice: h.avgPrice,
              unrealizedPnL: 0,
            })),
      }));
    },
    [],
  );

  const setFull = useCallback((p: Portfolio) => setPortfolio(p), []);

  return { portfolio, updateFromWs, setFull };
}

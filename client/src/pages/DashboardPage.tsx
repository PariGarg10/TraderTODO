import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useWebSocket } from '../hooks/useWebSocket';
import { usePrices } from '../hooks/usePrices';
import { usePortfolio } from '../hooks/usePortfolio';
import { Watchlist } from '../components/Watchlist';
import { OrderBook } from '../components/OrderBook';
import { OrderTicket } from '../components/OrderTicket';
import { PortfolioPanel } from '../components/PortfolioPanel';
import { CandlestickChart, buildCandles } from '../components/CandlestickChart';
import type { ServerEvent, User } from '../types';

interface Props {
  user: User;
  onLogout: () => void;
}

export function DashboardPage({ user, onLogout }: Props) {
  const [selected, setSelected] = useState<string | null>('AAPL');
  const [orderBook, setOrderBook] = useState({
    bestBid: null as number | null,
    bestAsk: null as number | null,
    depth: { bids: [] as { price: number; quantity: number }[], asks: [] as { price: number; quantity: number }[] },
  });
  const [priceTicks, setPriceTicks] = useState<{ price: number; timestamp: number }[]>([]);

  const { tickers, updatePrice, seed, getChangePct, list } = usePrices();
  const { portfolio, updateFromWs, setFull } = usePortfolio();

  const refreshPortfolio = useCallback(async () => {
    try {
      const p = await api.getPortfolio();
      setFull(p);
    } catch (err) {
      console.error(err);
    }
  }, [setFull]);

  const handleWsEvent = useCallback(
    (event: ServerEvent) => {
      if (event.type === 'price:update') {
        updatePrice(event.payload.symbol, event.payload.price, event.payload.timestamp);
        if (event.payload.symbol === selected) {
          setPriceTicks((prev) => [...prev.slice(-500), event.payload]);
        }
      } else if (event.type === 'orderbook:update' && event.payload.symbol === selected) {
        setOrderBook({
          bestBid: event.payload.bestBid,
          bestAsk: event.payload.bestAsk,
          depth: event.payload.depth,
        });
      } else if (event.type === 'portfolio:update') {
        updateFromWs(event.payload);
        refreshPortfolio();
      } else if (event.type === 'order:filled') {
        refreshPortfolio();
      }
    },
    [selected, updatePrice, updateFromWs, refreshPortfolio],
  );

  const { connected, subscribe } = useWebSocket(handleWsEvent);

  useEffect(() => {
    api.getTickers().then((t) => {
      seed(t);
      if (!selected && t.length) setSelected(t[0].symbol);
    });
    refreshPortfolio();
  }, [seed, refreshPortfolio, selected]);

  useEffect(() => {
    if (selected) {
      subscribe([selected]);
      setPriceTicks([]);
    }
  }, [selected, subscribe]);

  const candles = useMemo(() => buildCandles(priceTicks), [priceTicks]);
  const selectedTicker = selected ? tickers.get(selected) : undefined;

  const livePortfolio = useMemo(() => {
    const holdings = portfolio.holdings.map((h) => {
      const currentPrice = tickers.get(h.symbol)?.lastPrice ?? h.currentPrice;
      const unrealizedPnL = (currentPrice - h.avgPrice) * h.quantity;
      return { ...h, currentPrice, unrealizedPnL };
    });
    const totalUnrealizedPnL = holdings.reduce((s, h) => s + h.unrealizedPnL, 0);
    return { ...portfolio, holdings, totalUnrealizedPnL };
  }, [portfolio, tickers]);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-700 px-4 py-3 flex justify-between items-center bg-slate-900/80">
        <div>
          <span className="font-bold text-emerald-400">TradePulse</span>
          <span className="text-slate-500 text-sm ml-2">TraderTODO</span>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-red-500'}`} title={connected ? 'Connected' : 'Disconnected'} />
          <span className="text-slate-400">{user.email}</span>
          <button type="button" onClick={onLogout} className="text-slate-400 hover:text-white">
            Log out
          </button>
        </div>
      </header>

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 max-w-[1600px] mx-auto w-full">
        <div className="lg:col-span-2 max-h-[calc(100vh-80px)]">
          <Watchlist
            tickers={list}
            selected={selected}
            onSelect={setSelected}
            getChangePct={getChangePct}
          />
        </div>

        <div className="lg:col-span-7 space-y-4">
          {selected && (
            <>
              <CandlestickChart symbol={selected} candles={candles} />
              <OrderBook symbol={selected} {...orderBook} />
            </>
          )}
        </div>

        <div className="lg:col-span-3 space-y-4">
          {selected && selectedTicker && (
            <OrderTicket
              symbol={selected}
              lastPrice={selectedTicker.lastPrice}
              onOrderPlaced={refreshPortfolio}
            />
          )}
          <PortfolioPanel portfolio={livePortfolio} onRefresh={refreshPortfolio} />
        </div>
      </main>
    </div>
  );
}

import type { Ticker } from '../types';

interface Props {
  tickers: Ticker[];
  selected: string | null;
  onSelect: (symbol: string) => void;
  getChangePct: (symbol: string) => number;
}

export function Watchlist({ tickers, selected, onSelect, getChangePct }: Props) {
  return (
    <div className="bg-slate-800 rounded-lg p-3 h-full overflow-auto">
      <h2 className="text-sm font-semibold text-slate-300 mb-3 uppercase tracking-wide">Watchlist</h2>
      <ul className="space-y-1">
        {tickers.map((t) => {
          const pct = getChangePct(t.symbol);
          const up = pct >= 0;
          return (
            <li key={t.symbol}>
              <button
                type="button"
                onClick={() => onSelect(t.symbol)}
                className={`w-full text-left px-3 py-2 rounded flex justify-between items-center transition ${
                  selected === t.symbol ? 'bg-emerald-900/50 ring-1 ring-emerald-500' : 'hover:bg-slate-700'
                }`}
              >
                <div>
                  <div className="font-medium">{t.symbol}</div>
                  <div className="text-xs text-slate-400 truncate max-w-[120px]">{t.name}</div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-sm">${t.lastPrice.toFixed(2)}</div>
                  <div className={`text-xs font-mono ${up ? 'text-emerald-400' : 'text-red-400'}`}>
                    {up ? '+' : ''}{pct.toFixed(2)}%
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

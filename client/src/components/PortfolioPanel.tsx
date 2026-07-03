import type { Portfolio } from '../types';
import { api } from '../api';

interface Props {
  portfolio: Portfolio;
  onRefresh: () => void;
}

export function PortfolioPanel({ portfolio, onRefresh }: Props) {
  async function handleCancel(id: string) {
    try {
      await api.cancelOrder(id);
      onRefresh();
    } catch (err) {
      console.error(err);
    }
  }

  return (
    <div className="bg-slate-800 rounded-lg p-4 space-y-4">
      <div>
        <h3 className="text-sm font-medium text-slate-300">Portfolio</h3>
        <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
          <div>
            <div className="text-slate-400 text-xs">Cash</div>
            <div className="font-mono">${portfolio.cashBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
          </div>
          <div>
            <div className="text-slate-400 text-xs">Unrealized P&L</div>
            <div
              className={`font-mono ${portfolio.totalUnrealizedPnL >= 0 ? 'text-emerald-400' : 'text-red-400'}`}
            >
              {portfolio.totalUnrealizedPnL >= 0 ? '+' : ''}$
              {portfolio.totalUnrealizedPnL.toFixed(2)}
            </div>
          </div>
        </div>
      </div>

      <div>
        <h4 className="text-xs text-slate-400 uppercase mb-2">Holdings</h4>
        {portfolio.holdings.length === 0 ? (
          <p className="text-slate-500 text-sm">No positions</p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-slate-400 text-left">
                <th className="pb-1">Symbol</th>
                <th>Qty</th>
                <th>Avg</th>
                <th>Now</th>
                <th>P&L</th>
              </tr>
            </thead>
            <tbody>
              {portfolio.holdings.map((h) => (
                <tr key={h.symbol} className="font-mono">
                  <td className="py-1">{h.symbol}</td>
                  <td>{h.quantity}</td>
                  <td>{h.avgPrice.toFixed(2)}</td>
                  <td>{h.currentPrice.toFixed(2)}</td>
                  <td className={h.unrealizedPnL >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                    {h.unrealizedPnL >= 0 ? '+' : ''}{h.unrealizedPnL.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div>
        <h4 className="text-xs text-slate-400 uppercase mb-2">Open Orders</h4>
        {portfolio.openOrders.length === 0 ? (
          <p className="text-slate-500 text-sm">None</p>
        ) : (
          <ul className="space-y-2">
            {portfolio.openOrders.map((o) => (
              <li key={o.id} className="flex justify-between items-center text-xs bg-slate-900/50 rounded px-2 py-1.5">
                <span>
                  <span className={o.side === 'BUY' ? 'text-emerald-400' : 'text-red-400'}>{o.side}</span>{' '}
                  {o.quantity - o.filledQuantity} {o.symbol} @{' '}
                  {o.price !== null ? o.price.toFixed(2) : 'MKT'}
                </span>
                <button
                  type="button"
                  onClick={() => handleCancel(o.id)}
                  className="text-red-400 hover:text-red-300 px-2"
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

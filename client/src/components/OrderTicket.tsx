import { FormEvent, useState } from 'react';
import { api } from '../api';

interface Props {
  symbol: string;
  lastPrice: number;
  onOrderPlaced: () => void;
}

export function OrderTicket({ symbol, lastPrice, onOrderPlaced }: Props) {
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [type, setType] = useState<'LIMIT' | 'MARKET'>('LIMIT');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.placeOrder({
        symbol,
        side,
        type,
        quantity: parseInt(quantity, 10),
        price: type === 'LIMIT' ? parseFloat(price) : undefined,
      });
      onOrderPlaced();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-slate-800 rounded-lg p-4">
      <h3 className="text-sm font-medium text-slate-300 mb-3">Place Order — {symbol}</h3>
      <p className="text-xs text-slate-400 mb-3">Last: ${lastPrice.toFixed(2)}</p>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex gap-2">
          {(['BUY', 'SELL'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSide(s)}
              className={`flex-1 py-2 rounded text-sm font-medium ${
                side === s
                  ? s === 'BUY'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-red-600 text-white'
                  : 'bg-slate-700 text-slate-300'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          {(['LIMIT', 'MARKET'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={`flex-1 py-1.5 rounded text-xs ${
                type === t ? 'bg-slate-600 text-white' : 'bg-slate-700/50 text-slate-400'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {type === 'LIMIT' && (
          <label className="block text-xs text-slate-400">
            Price
            <input
              type="number"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder={lastPrice.toFixed(2)}
              className="mt-1 w-full bg-slate-900 border border-slate-600 rounded px-3 py-2 text-sm"
              required
            />
          </label>
        )}

        <label className="block text-xs text-slate-400">
          Quantity
          <input
            type="number"
            min="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="mt-1 w-full bg-slate-900 border border-slate-600 rounded px-3 py-2 text-sm"
            required
          />
        </label>

        {error && <p className="text-red-400 text-xs">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className={`w-full py-2.5 rounded font-medium text-sm ${
            side === 'BUY' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-red-600 hover:bg-red-500'
          } disabled:opacity-50`}
        >
          {loading ? 'Submitting…' : `${side} ${symbol}`}
        </button>
      </form>
    </div>
  );
}

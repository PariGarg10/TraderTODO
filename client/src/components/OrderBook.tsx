interface Props {
  symbol: string;
  bestBid: number | null;
  bestAsk: number | null;
  depth: { bids: { price: number; quantity: number }[]; asks: { price: number; quantity: number }[] };
}

export function OrderBook({ symbol, bestBid, bestAsk, depth }: Props) {
  return (
    <div className="bg-slate-800 rounded-lg p-3">
      <h3 className="text-sm font-medium text-slate-300 mb-2">{symbol} Order Book</h3>
      <div className="grid grid-cols-2 gap-4 text-xs font-mono">
        <div>
          <div className="text-emerald-400 mb-1">Bids {bestBid !== null ? `@ ${bestBid.toFixed(2)}` : ''}</div>
          {depth.bids.length === 0 && <div className="text-slate-500">—</div>}
          {depth.bids.map((l) => (
            <div key={`b-${l.price}`} className="flex justify-between text-emerald-300/80">
              <span>{l.price.toFixed(2)}</span>
              <span>{l.quantity}</span>
            </div>
          ))}
        </div>
        <div>
          <div className="text-red-400 mb-1">Asks {bestAsk !== null ? `@ ${bestAsk.toFixed(2)}` : ''}</div>
          {depth.asks.length === 0 && <div className="text-slate-500">—</div>}
          {depth.asks.map((l) => (
            <div key={`a-${l.price}`} className="flex justify-between text-red-300/80">
              <span>{l.price.toFixed(2)}</span>
              <span>{l.quantity}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

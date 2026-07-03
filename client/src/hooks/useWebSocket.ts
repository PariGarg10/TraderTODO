import { useCallback, useEffect, useRef, useState } from 'react';
import type { ServerEvent } from '../types';

const WS_URL = import.meta.env.VITE_WS_URL ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

export function useWebSocket(onEvent: (event: ServerEvent) => void) {
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const subsRef = useRef<Set<string>>(new Set());
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  const send = useCallback((msg: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  const subscribe = useCallback(
    (symbols: string[]) => {
      const normalized = symbols.map((s) => s.toUpperCase());
      const toAdd = normalized.filter((s) => !subsRef.current.has(s));
      const toRemove = [...subsRef.current].filter((s) => !normalized.includes(s));

      toRemove.forEach((s) => subsRef.current.delete(s));
      toAdd.forEach((s) => subsRef.current.add(s));

      if (toRemove.length) send({ type: 'unsubscribe:tickers', payload: toRemove });
      if (toAdd.length) send({ type: 'subscribe:tickers', payload: toAdd });
    },
    [send],
  );

  useEffect(() => {
    let retryTimer: ReturnType<typeof setTimeout>;
    let alive = true;

    function connect() {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        if (subsRef.current.size) {
          ws.send(JSON.stringify({ type: 'subscribe:tickers', payload: [...subsRef.current] }));
        }
      };

      ws.onmessage = (ev) => {
        try {
          const event = JSON.parse(ev.data) as ServerEvent;
          onEventRef.current(event);
        } catch {
          /* ignore malformed */
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (alive) retryTimer = setTimeout(connect, 2000);
      };

      ws.onerror = () => ws.close();
    }

    connect();
    return () => {
      alive = false;
      clearTimeout(retryTimer);
      wsRef.current?.close();
    };
  }, []);

  return { connected, subscribe };
}

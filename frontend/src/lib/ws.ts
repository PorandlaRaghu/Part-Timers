import { useEffect, useRef, useState } from 'react';
import { API_BASE_URL, IS_STATIC_DEMO } from './api';

export function getWsBaseUrl(): string {
  const envUrl = import.meta.env.VITE_WS_URL as string | undefined;
  if (envUrl) return envUrl.replace(/\/$/, '');
  const base = API_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8000');
  return base.replace(/^http/, 'ws').replace(/\/$/, '');
}

export interface UseWebSocketOptions<T = unknown> {
  path: string | null;
  enabled?: boolean;
  onMessage?: (data: T) => void;
  reconnectIntervalMs?: number;
}

export function useWebSocket<T = Record<string, unknown>>({
  path,
  enabled = true,
  onMessage,
  reconnectIntervalMs = 3000,
}: UseWebSocketOptions<T>) {
  const [connected, setConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<T | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const timerRef = useRef<number | null>(null);
  const onMessageRef = useRef(onMessage);

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    if (IS_STATIC_DEMO || !enabled || !path) {
      setConnected(false);
      return;
    }

    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      const cleanPath = path.startsWith('/') ? path : `/${path}`;
      const url = `${getWsBaseUrl()}${cleanPath}`;
      try {
        const ws = new WebSocket(url);
        wsRef.current = ws;

        ws.onopen = () => {
          if (!cancelled) setConnected(true);
        };

        ws.onmessage = (event) => {
          if (cancelled) return;
          try {
            const parsed = JSON.parse(event.data) as T;
            setLastMessage(parsed);
            onMessageRef.current?.(parsed);
          } catch {
            // ignore non-JSON heartbeats
          }
        };

        ws.onerror = () => {
          ws.close();
        };

        ws.onclose = () => {
          if (cancelled) return;
          setConnected(false);
          timerRef.current = window.setTimeout(connect, reconnectIntervalMs);
        };
      } catch {
        timerRef.current = window.setTimeout(connect, reconnectIntervalMs);
      }
    };

    connect();

    return () => {
      cancelled = true;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [path, enabled, reconnectIntervalMs]);

  const send = (payload: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
      return true;
    }
    return false;
  };

  return { connected, lastMessage, send };
}

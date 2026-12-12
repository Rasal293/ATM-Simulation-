import { useEffect, useRef, useState } from 'react';
import { RealtimeWsEvent } from '../types/atm';

export function useRealtimeSocket(onEvent?: (event: RealtimeWsEvent) => void) {
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<RealtimeWsEvent | null>(null);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    let active = true;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      try {
        ws = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        if (!active) return;
        attempt = 0;
        setConnected(true);
      };

      ws.onmessage = (msg) => {
        if (!active) return;
        try {
          const parsed = JSON.parse(String(msg.data)) as RealtimeWsEvent;
          setLastEvent(parsed);
          onEventRef.current?.(parsed);
        } catch {
          // ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setConnected(false);
        scheduleReconnect();
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    const scheduleReconnect = () => {
      if (!active) return;
      const delay = Math.min(8000, 1000 * Math.pow(1.5, attempt));
      attempt += 1;
      retryTimer = window.setTimeout(connect, delay);
    };

    connect();

    return () => {
      active = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, []);

  return { connected, lastEvent };
}

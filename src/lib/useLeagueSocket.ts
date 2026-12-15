import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveMatchState, RoomState } from '../../shared/types';

export function getOrCreateManagerId(): string {
  const key = 'prancheta_manager_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = `mgr-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export function useLeagueSocket(roomCode: string | null, managerName: string) {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const managerIdRef = useRef<string>(getOrCreateManagerId());

  useEffect(() => {
    if (!roomCode) {
      setRoom(null);
      setConnected(false);
      return;
    }

    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setConnected(true);
        setErrorMsg(null);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomCode,
            managerId: managerIdRef.current,
            managerName: managerName || 'Técnico',
          })
        );
      };

      ws.onmessage = (evt) => {
        if (cancelled) return;
        try {
          const data = JSON.parse(evt.data) as {
            type: string;
            state?: RoomState;
            liveMatches?: Record<string, LiveMatchState>;
            message?: string;
          };
          if (data.type === 'room:state' && data.state) {
            setRoom(data.state);
          } else if (data.type === 'match:tick' && data.liveMatches) {
            setRoom((prev) =>
              prev ? { ...prev, liveMatches: data.liveMatches! } : prev
            );
          } else if (data.type === 'error' && data.message) {
            setErrorMsg(data.message);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        setConnected(false);
        reconnectTimer = setTimeout(connect, 1500);
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [roomCode, managerName]);

  const send = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const clearError = useCallback(() => setErrorMsg(null), []);

  return {
    room,
    connected,
    errorMsg,
    clearError,
    managerId: managerIdRef.current,
    send,
  };
}

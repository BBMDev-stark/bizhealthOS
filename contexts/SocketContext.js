/**
 * contexts/SocketContext.js
 * FIX: Socket.io không hoạt động trên Vercel serverless.
 * Stub này cung cấp cùng interface (on/off/connected) nhưng dùng polling
 * thay vì WebSocket persistent connection.
 * Components dùng useSocket() sẽ không bị crash.
 */
import { createContext, useContext, useCallback, useState, useEffect, useRef } from 'react';
import { useAuth } from './AuthContext';

const SocketContext = createContext({ on: () => {}, off: () => {}, connected: false });

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const listenersRef = useRef({});

  // Polling: check for updates every 30 seconds when user is logged in
  useEffect(() => {
    if (!user) { setConnected(false); return; }
    setConnected(true);

    const poll = setInterval(async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
        if (!token) return;
        const res = await fetch('/api/v1/dashboard', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        // Emit bhi_update to any registered listeners
        const bhiListeners = listenersRef.current['bhi_update'] || [];
        bhiListeners.forEach(fn => fn({ bhi: data?.data?.bhi }));
      } catch (_) {}
    }, 30000);

    return () => { clearInterval(poll); setConnected(false); };
  }, [user]);

  const on = useCallback((event, fn) => {
    if (!listenersRef.current[event]) listenersRef.current[event] = [];
    listenersRef.current[event].push(fn);
  }, []);

  const off = useCallback((event, fn) => {
    if (!listenersRef.current[event]) return;
    listenersRef.current[event] = listenersRef.current[event].filter(f => f !== fn);
  }, []);

  return (
    <SocketContext.Provider value={{ connected, on, off }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);

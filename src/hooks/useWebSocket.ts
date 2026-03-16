import { useEffect, useRef } from 'react';

export const useWebSocket = (onMessage: (event: string, data: any) => void) => {
  const ws = useRef<WebSocket | null>(null);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    ws.current = new WebSocket(wsUrl);

    ws.current.onmessage = (event) => {
      try {
        const { event: eventName, data } = JSON.parse(event.data);
        onMessage(eventName, data);
      } catch (e) {
        console.error('Failed to parse WS message', e);
      }
    };

    ws.current.onclose = () => {
      console.log('WS disconnected');
      // Simple reconnect logic could go here
    };

    return () => {
      ws.current?.close();
    };
  }, [onMessage]);

  return ws.current;
};

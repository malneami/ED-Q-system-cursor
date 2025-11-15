import { useEffect, useState, useRef, useCallback } from 'react';

export interface DisplaySnapshot {
  waitingForTriage: string[];
  waitingByZone: Record<string, string[]>;
  nextUpByZone: Record<string, string[]>;
  nowCalling: Array<{
    token: string;
    zoneName?: string;
    roomCode?: string;
    callCount?: number;
  }>;
}

interface UseQueueStreamOptions {
  enabled?: boolean;
  onError?: (error: Error) => void;
}

interface UseQueueStreamResult {
  data: DisplaySnapshot | null;
  isConnected: boolean;
  isLoading: boolean;
  error: Error | null;
  reconnect: () => void;
  lastUpdated: Date | null;
}

export function useQueueStream(options: UseQueueStreamOptions = {}): UseQueueStreamResult {
  const { enabled = true, onError } = options;
  
  const [data, setData] = useState<DisplaySnapshot | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 10;
  const baseReconnectDelay = 1000;

  const disconnect = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    setIsConnected(false);
  }, []);

  const connect = useCallback(() => {
    if (!enabled || typeof window === 'undefined') return;

    const streamUrl = process.env.NEXT_PUBLIC_API_STREAM_URL;
    if (!streamUrl) {
      const err = new Error('NEXT_PUBLIC_API_STREAM_URL is not configured');
      setError(err);
      setIsLoading(false);
      onError?.(err);
      return;
    }

    disconnect();
    setIsLoading(true);
    setError(null);

    try {
      const eventSource = new EventSource(streamUrl);
      eventSourceRef.current = eventSource;

      eventSource.onopen = () => {
        setIsConnected(true);
        setIsLoading(false);
        setError(null);
        reconnectAttemptsRef.current = 0;
      };

      eventSource.onmessage = (event) => {
        try {
          const snapshot = JSON.parse(event.data) as DisplaySnapshot;
          setData(snapshot);
          setLastUpdated(new Date());
          setError(null);
        } catch (err) {
          console.error('Failed to parse SSE data:', err);
        }
      };

      eventSource.onerror = () => {
        setIsConnected(false);
        setIsLoading(false);
        
        const err = new Error('SSE connection error');
        setError(err);
        onError?.(err);

        eventSource.close();
        eventSourceRef.current = null;

        if (reconnectAttemptsRef.current < maxReconnectAttempts) {
          const delay = Math.min(
            baseReconnectDelay * Math.pow(2, reconnectAttemptsRef.current),
            30000
          );
          
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectAttemptsRef.current += 1;
            connect();
          }, delay);
        }
      };
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to create EventSource');
      setError(error);
      setIsLoading(false);
      setIsConnected(false);
      onError?.(error);
    }
  }, [enabled, disconnect, onError]);

  const reconnect = useCallback(() => {
    reconnectAttemptsRef.current = 0;
    connect();
  }, [connect]);

  useEffect(() => {
    if (enabled) {
      connect();
    } else {
      disconnect();
    }

    return () => {
      disconnect();
    };
  }, [enabled, connect, disconnect]);

  return {
    data,
    isConnected,
    isLoading,
    error,
    reconnect,
    lastUpdated,
  };
}

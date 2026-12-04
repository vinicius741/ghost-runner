import { useEffect, useState, useCallback, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';

export type SocketEventHandler<T = unknown> = (data: T) => void;

export type ConnectionState = 'connecting' | 'connected' | 'disconnected' | 'error';

export interface UseSocketResult {
  socket: Socket | null;
  connected: boolean;
  connectionState: ConnectionState;
  on: <T = unknown>(event: string, handler: SocketEventHandler<T>) => void;
  off: <T = unknown>(event: string, handler: SocketEventHandler<T>) => void;
  offAll: (event: string) => void;
  emit: <T = unknown>(event: string, data?: T) => void;
  disconnect: () => void;
  reconnect: () => void;
}

export interface UseSocketOptions {
  url?: string;
  path?: string;
  autoConnect?: boolean;
  reconnection?: boolean;
  reconnectionAttempts?: number;
  reconnectionDelay?: number;
  reconnectionDelayMax?: number;
  timeout?: number;
  onConnect?: () => void;
  onDisconnect?: (reason: string) => void;
  onError?: (error: Error) => void;
}

interface EventHandlerMap {
  [event: string]: Set<SocketEventHandler>;
}

export function useSocket(options: UseSocketOptions = {}): UseSocketResult {
  const {
    url,
    path = '/socket.io/',
    autoConnect = true,
    reconnection = true,
    reconnectionAttempts = Infinity,
    reconnectionDelay = 1000,
    reconnectionDelayMax = 5000,
    timeout = 20000,
    onConnect,
    onDisconnect,
    onError,
  } = options;

  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const handlersRef = useRef<EventHandlerMap>({});
  const socketRef = useRef<Socket | null>(null);

  const on = useCallback(<T = unknown>(event: string, handler: SocketEventHandler<T>): void => {
    if (!handlersRef.current[event]) {
      handlersRef.current[event] = new Set();
    }
    handlersRef.current[event].add(handler as SocketEventHandler);

    if (socketRef.current) {
      socketRef.current.on(event, handler as SocketEventHandler);
    }
  }, []);

  const off = useCallback(<T = unknown>(event: string, handler: SocketEventHandler<T>): void => {
    const handlers = handlersRef.current[event];
    if (handlers) {
      if (socketRef.current) {
        socketRef.current.off(event, handler as SocketEventHandler);
      }

      handlers.delete(handler as SocketEventHandler);

      if (handlers.size === 0) {
        delete handlersRef.current[event];
      }
    }
  }, []);

  const offAll = useCallback((event: string): void => {
    const handlers = handlersRef.current[event];
    if (handlers && socketRef.current) {
      handlers.forEach((handler) => {
        socketRef.current?.off(event, handler);
      });
      delete handlersRef.current[event];
    }
  }, []);

  const emit = useCallback(<T = unknown>(event: string, data?: T): void => {
    if (socketRef.current?.connected) {
      socketRef.current.emit(event, data);
    }
  }, []);

  const disconnect = useCallback((): void => {
    if (socketRef.current) {
      socketRef.current.disconnect();
    }
  }, []);

  const reconnect = useCallback((): void => {
    if (socketRef.current) {
      socketRef.current.connect();
    }
  }, []);

  useEffect(() => {
    const newSocket = io(url, {
      path,
      autoConnect,
      reconnection,
      reconnectionAttempts,
      reconnectionDelay,
      reconnectionDelayMax,
      timeout,
    });

    socketRef.current = newSocket;
    setSocket(newSocket);
    setConnectionState('connecting');

    newSocket.on('connect', () => {
      setConnected(true);
      setConnectionState('connected');
      onConnect?.();
    });

    newSocket.on('disconnect', (reason) => {
      setConnected(false);
      setConnectionState('disconnected');
      onDisconnect?.(reason);
    });

    newSocket.on('connect_error', (error) => {
      setConnected(false);
      setConnectionState('error');
      onError?.(error);
    });

    Object.entries(handlersRef.current).forEach(([event, handlers]) => {
      handlers.forEach((handler) => {
        newSocket.on(event, handler);
      });
    });

    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const currentHandlers = handlersRef.current;
      Object.entries(currentHandlers).forEach(([event, handlers]) => {
        handlers.forEach((handler) => {
          newSocket.off(event, handler);
        });
      });
      newSocket.disconnect();
      socketRef.current = null;
    };
    // Only run on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    socket,
    connected,
    connectionState,
    on,
    off,
    offAll,
    emit,
    disconnect,
    reconnect,
  };
}

export function useSocketEvent<T = unknown>(
  socket: Socket | null,
  event: string,
  handler: SocketEventHandler<T>
): void {
  useEffect(() => {
    if (!socket) return;

    socket.on(event, handler as SocketEventHandler);
    return () => {
      socket.off(event, handler as SocketEventHandler);
    };
  }, [socket, event, handler]);
}

export function useSocketReconnect(
  socket: Socket | null,
  onReconnect: () => void
): void {
  const wasConnectedRef = useRef(false);

  useEffect(() => {
    if (!socket) return;

    const handleConnect = () => {
      if (wasConnectedRef.current) {
        onReconnect();
      }
      wasConnectedRef.current = true;
    };

    const handleDisconnect = () => {
      wasConnectedRef.current = true;
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
    };
  }, [socket, onReconnect]);
}

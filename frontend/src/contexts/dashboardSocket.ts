import { io, Socket } from 'socket.io-client';

let socketInstance: Socket | null = null;

// One connection shared by all dashboard hooks.
export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io();
  }
  return socketInstance;
}

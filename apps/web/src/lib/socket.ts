'use client';
import { io, type Socket } from 'socket.io-client';

let socket: Socket | null = null;
export function getSocket(): Socket {
  if (!socket) {
    const url = process.env.NEXT_PUBLIC_SOCKET_URL || (typeof window !== 'undefined' ? window.location.origin : '');
    socket = io(url, { withCredentials: true, transports: ['websocket', 'polling'], reconnection: true, reconnectionDelay: 800, reconnectionDelayMax: 4000 });
  }
  return socket;
}
export function resetSocket() {
  socket?.close();
  socket = null;
}

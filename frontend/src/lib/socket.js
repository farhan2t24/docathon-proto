import { io } from 'socket.io-client';

// Adjust URL if backend runs elsewhere
export const socket = io('http://localhost:4000', {
  transports: ['websocket'],
});



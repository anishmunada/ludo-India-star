import { io } from 'socket.io-client';
export const socket = io(import.meta.env.VITE_SERVER_URL || undefined, {
  autoConnect: false, transports: ['websocket', 'polling'], reconnectionDelay: 500, reconnectionDelayMax: 4000,
});
/** Promise wrapper around acknowledged socket events. */
export const call = (event, data = {}) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('Server not responding. Check your connection.')), 9000);
  socket.emit(event, data, (r) => { clearTimeout(t); r && r.ok ? resolve(r) : reject(new Error((r && r.error) || 'Something went wrong')); });
});

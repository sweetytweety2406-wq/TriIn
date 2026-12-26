import axios from 'axios';
import { io } from 'socket.io-client';

const SERVER_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');
const API_BASE = SERVER_URL.endsWith('/api') ? SERVER_URL : `${SERVER_URL}/api`;
const SOCKET_URL = SERVER_URL.replace(/\/api$/, '');



export const api = axios.create({
  baseURL: API_BASE,
});

// Automatically attach JWT token to every API request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('triin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const createSocket = (token) =>
  io(SOCKET_URL, {
    auth: { token },
    autoConnect: true,
  });

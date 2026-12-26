import axios from 'axios';
import { io } from 'socket.io-client';

const API_BASE = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';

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

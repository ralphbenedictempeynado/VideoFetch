import { api } from './api.js';

export const register = (email, password) => api.post('/auth/register', { email, password }).then((r) => r.data);
export const login = (email, password) => api.post('/auth/login', { email, password }).then((r) => r.data);
export const logout = () => api.post('/auth/logout').then((r) => r.data);
export const getProfile = () => api.get('/auth/profile').then((r) => r.data);
export const connectTikTok = () => api.post('/auth/tiktok/connect').then((r) => r.data);
export const disconnectTikTok = () => api.delete('/auth/tiktok').then((r) => r.data);

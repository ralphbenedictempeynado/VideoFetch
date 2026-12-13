import { api } from './api.js';

export const ALLOWED_UPLOAD_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];

/** Streams the raw file to the backend. The server verifies type, size and ownership claims. */
export async function uploadFile(file, { videoUrl, onProgress } = {}) {
  const params = { fileName: file.name };
  if (videoUrl) params.videoUrl = videoUrl;
  const { data } = await api.post('/download/upload', file, {
    params,
    timeout: 0,
    headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-Rights-Confirmation': 'owner' },
    onUploadProgress: (e) => onProgress?.(e.total ? e.loaded / e.total : 0),
  });
  return data.file;
}

export const listMyFiles = () => api.get('/download/mine').then((r) => r.data.files);
export const deleteFile = (id) => api.delete(`/download/${id}`).then((r) => r.data);

/** Requests a short-lived signed link and starts the browser download. */
export async function startDownload(body) {
  const { data } = await api.post('/download/request', body);
  const base = import.meta.env.VITE_API_BASE_URL || '';
  window.location.assign(`${base}${data.downloadUrl}`);
  return data;
}

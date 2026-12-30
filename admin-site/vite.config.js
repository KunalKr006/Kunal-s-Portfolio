import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const to = 'http://localhost:4001';
export default defineConfig({ plugins: [react()], server: { port: 5174, strictPort: true, proxy: { '/api': to, '/media': to } } });

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const to = 'http://localhost:4000';
export default defineConfig({ plugins: [react()], server: { port: 5173, strictPort: true, proxy: { '/api': to, '/media': to } } });

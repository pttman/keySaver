import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command, mode }) => ({
  base: './',
  plugins: [react(), {
    name: 'production-content-policy',
    transformIndexHtml: command === 'build' && mode !== 'tauri' ? () => [{
      tag: 'meta', injectTo: 'head',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-src 'none'",
      },
    }] : undefined,
  }],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
}));

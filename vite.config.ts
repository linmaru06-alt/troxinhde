import "./ocr-assets.mjs";
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomeSearch } from './src/components/HomeSearch';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { VitePWA } from 'vite-plugin-pwa';
import { visualizer } from 'rollup-plugin-visualizer';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'home-search-html',
      transformIndexHtml(html) {
        return html.replace('<!--home-search-->', renderToStaticMarkup(createElement(HomeSearch, {})));
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      // Đăng ký trong src/main.tsx bằng virtual:pwa-register để tự tải lại khi có bản mới
      injectRegister: false,
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        name: 'Trọ Xinh - Nền Tảng Tìm Trọ An Tâm tại Hà Nội',
        short_name: 'Trọ Xinh',
        description: 'Tìm phòng trọ sinh viên đã kiểm duyệt 100% tại Hà Nội',
        theme_color: '#00a854',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: '/logo.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/logo.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
      workbox: {
        globIgnores: ['ocr-v6/**'],
        navigateFallbackDenylist: [/^\/admin(?:[/?]|$)/],
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: { maxEntries: 20, maxAgeSeconds: 86400 * 365 },
            },
          },
          {
            urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp)$/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'images-cache',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 100, maxAgeSeconds: 86400 * 30 },
            },
          },
        ],
      },
    }),
    ...(process.env.ANALYZE === 'true'
      ? [
          visualizer({
            filename: 'stats.html',
            gzipSize: true,
            brotliSize: true,
            open: false,
          }),
        ]
      : []),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom', 'zustand', 'react-helmet-async', '@tanstack/react-query'],
          'leaflet-vendor': ['leaflet', 'react-leaflet'],
          'ui-vendor': ['framer-motion', 'lucide-react', 'clsx', 'tailwind-merge'],
          'supabase-vendor': ['@supabase/supabase-js'],
        },
      },
    },
  },
  server: {
    port: 3000,
    open: false,
  },
});

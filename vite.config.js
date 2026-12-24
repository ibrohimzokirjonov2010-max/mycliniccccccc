import base44 from "@base44/vite-plugin"
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import fs from 'fs'
import path from 'path'
import { VitePWA } from 'vite-plugin-pwa'
import { runtimeCachingPatterns } from './src/lib/swRoutes.js'

const swBuildToken = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function swBuildTokenPlugin() {
  const source = `self.SW_RELOAD_TOKEN = ${JSON.stringify(swBuildToken)};\n`;
  return {
    name: 'sw-build-token',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sw-build-token.js', source });
    },
    writeBundle(options) {
      const dir = options.dir || path.resolve('dist');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'sw-build-token.js'), source);
    },
  };
}

// https://vite.dev/config/
const vercelEnv = process.env.VERCEL_ENV || '';
const signupPreviewFlag = vercelEnv === 'production'
  ? ''
  : vercelEnv === 'preview'
    ? '1'
    : (process.env.VITE_SIGNUP_V3_PREVIEW === '1' ? '1' : '');

export default defineConfig({
  define: {
    'import.meta.env.VITE_VERCEL_ENV': JSON.stringify(vercelEnv),
    'import.meta.env.VITE_SIGNUP_V3_PREVIEW': JSON.stringify(signupPreviewFlag),
    'import.meta.env.VITE_BUILD_ID': JSON.stringify(swBuildToken),
  },
  logLevel: 'warn',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    }
  },
  server: {
    port: 5175,
    host: true,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        secure: false,
      },
      '/notifications': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        secure: false,
      },
    },
    hmr: {
      overlay: false,
    },
    // Fayllarni kuzatishni optimallashtirish
    watch: {
      usePolling: false,
      ignored: ['**/node_modules/**', '**/dist/**', '**/.git/**'],
    },
  },
  // EsBuild - juda tez transpilatsiya
  esbuild: {
    target: 'es2020',
    legalComments: 'none',
    treeShaking: true,
  },
  optimizeDeps: {
    include: [
      'react', 
      'react-dom', 
      'react-dom/client',
      'react-router-dom', 
      'framer-motion', 
      'lucide-react', 
      'recharts',
      '@supabase/supabase-js',
      '@tanstack/react-query',
      'date-fns',
      'sonner',
      'clsx',
      'class-variance-authority',
    ],
    // Barcha dependencylarni bir marta oldindan compile qiladi
    force: false,
  },
  build: {
    target: 'es2020',
    // Minifikatsiya tezroq
    minify: 'esbuild',
    // Source map ni o'chirish (build tezroq)
    sourcemap: false,
    rollupOptions: {
      output: {
        // Katta fayllarni bo'laklarga bo'lish
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-ui': ['framer-motion', 'lucide-react'],
          'vendor-charts': ['recharts'],
          'vendor-pdf': ['jspdf', 'html2canvas'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-query': ['@tanstack/react-query'],
          'vendor-utils': ['date-fns', 'clsx', 'class-variance-authority'],
          // 🔑 base44Client (87KB) ni asosiy bundle dan ajratish
          // Brauzer uni parallel yuklaydi — boshlang'ich sahifa tezroq ochiladi
          'api-base44': ['./src/api/base44Client.jsx'],
        },
        // Module preloading: bog'liq chunk'larni oldindan yuklash
        experimentalMinChunkSize: 10_000,

        // Chunk fayl nomlari
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      }
    },
    chunkSizeWarningLimit: 2000,
  },
  plugins: [
    base44({
      legacySDKImports: process.env.BASE44_LEGACY_SDK_IMPORTS === 'true',
      hmrNotifier: false,
      navigationNotifier: false,
      analyticsTracker: false,
      visualEditAgent: false
    }),
    swBuildTokenPlugin(),
    react({
      // Babel o'rniga esbuild ishlatish — 20x tez
      babel: false,
    }),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'favicon.ico', 'favicon.png', 'favicon-32.png', 'apple-touch-icon.png', 'icon-192x192.png', 'icon-512x512.png', 'icon-maskable-192.png', 'icon-maskable-512.png', 'og-image.png', 'storage-boot.js'],
      manifest: false, // manifest.json allaqachon public/ da bor
      workbox: {
        // Offline shell stays precached (navigateFallback: 'index.html').
        // A new worker claims clients and does not navigate them. The page
        // reloads once, from controllerchange, only when no dialog or dirty form is open.
        globPatterns: ['**/*.{js,css,html,ico,svg,woff,woff2}'],
        globIgnores: ['**/teeth/**', '**/sw-activate-reload.js', '**/sw-build-token.js'],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        navigateFallback: 'index.html',
        importScripts: [`sw-build-token.js?v=${swBuildToken}`, 'sw-activate-reload.js'],
        runtimeCaching: [
          {
            urlPattern: runtimeCachingPatterns.api,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              networkTimeoutSeconds: 10,
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [0, 200] }
            }
          },
          {
            urlPattern: runtimeCachingPatterns.assets,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'assets-cache-v17-lower-original',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 7 },
              cacheableResponse: { statuses: [200] }
            }
          },
          {
            // Tooth PNGs change in place. SWR + ?v= in the URL, never 30-day CacheFirst.
            urlPattern: runtimeCachingPatterns.teethPng,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'teeth-png-v5-lower-original',
              expiration: { maxEntries: 450, maxAgeSeconds: 60 * 60 * 24 * 7 },
              cacheableResponse: { statuses: [200] }
            }
          },
          {
            urlPattern: runtimeCachingPatterns.images,
            handler: 'CacheFirst',
            options: {
              cacheName: 'images-cache-v4-evrodent',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] }
            }
          },
          {
            urlPattern: runtimeCachingPatterns.googleFonts,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-cache' }
          }
        ]
      },
      devOptions: {
        enabled: false // Dev rejimda o'chirish (HMR bilan muammo bo'lmasin)
      }
    })
  ]
});

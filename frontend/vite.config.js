// frontend/vite.config.js
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Dev requests go through the same-origin /api proxy. VITE_API_URL is a
  // build-time setting for production; VITE_PROXY_TARGET (or the default
  // localhost backend) is what the dev proxy actually connects to.
  const apiTarget = (process.env.VITE_PROXY_TARGET || env.VITE_PROXY_TARGET || 'http://localhost:5000').replace(/\/api\/?$/, '');
  
  return {
    plugins: [
      react({
        jsxRuntime: 'automatic',
      }),
    ],
    
    resolve: {
      alias: {
        '@': '/src',
        '@components': '/src/components',
        '@pages': '/src/pages',
        '@utils': '/src/utils',
        '@hooks': '/src/hooks',
        '@context': '/src/context',
        '@api': '/src/api',
      },
    },
    
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          secure: false,
        },
        '/uploads': {
          target: apiTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
    
    build: {
      outDir: 'dist',
      sourcemap: false,
      minify: 'esbuild',
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom', 'react-router-dom'],
            // lucide is used by the eager app shell; framer-motion is only used
            // by lazy routes. Separate chunks keep motion out of first paint.
            icons: ['lucide-react'],
            motion: ['framer-motion'],
            charts: ['recharts'],
          },
        },
      },
      chunkSizeWarningLimit: 1000,
    },
    
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-router-dom',
        'axios',
      ],
    },
    
    base: '/',
  };
});
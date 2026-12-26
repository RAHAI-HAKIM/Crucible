import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // `--mode preview-single`: one self-contained HTML file (mock mode, hash routing) for sharing a clickable preview.
  const single = mode === 'preview-single';
  return {
    base: single ? './' : '/',
    plugins: [react()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    css: { modules: { localsConvention: 'camelCaseOnly' } },
    server: {
      port: 5173,
      // In live mode, Django REST Framework runs on VITE_API_PROXY_TARGET (default :8000).
      proxy: env.VITE_API_MODE === 'live'
        ? { '/api': { target: env.VITE_API_PROXY_TARGET || 'http://localhost:8000', changeOrigin: true }, '/accounts': { target: env.VITE_API_PROXY_TARGET || 'http://localhost:8000', changeOrigin: true } }
        : undefined,
    },
    build: single
      ? { target: 'es2022', outDir: 'dist-preview', assetsInlineLimit: 100_000_000, cssCodeSplit: false, chunkSizeWarningLimit: 5000, rollupOptions: { output: { inlineDynamicImports: true } } }
      : {
      target: 'es2022',
      // ECharts (core + bar/line + SVG renderer) is ~540 kB min; it is only loaded with the dashboard route.
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/echarts') || id.includes('node_modules/zrender')) return 'charts';
            if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) return 'react';
            return undefined;
          },
        },
      },
    },
  };
});

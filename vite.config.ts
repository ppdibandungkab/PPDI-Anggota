import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    build: {
      target: 'es2022',
      sourcemap: false,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 1500,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('exceljs')) return 'vendor-exceljs';
            if (id.includes('xlsx')) return 'vendor-xlsx';
            if (
              id.includes('jspdf') ||
              id.includes('html2canvas') ||
              id.includes('html-to-image') ||
              id.includes('dompurify')
            ) {
              return 'vendor-pdf';
            }
            if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
            if (id.includes('/motion/') || id.includes('/framer-motion/')) return 'vendor-motion';
            if (id.includes('/qrcode/')) return 'vendor-qr';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (
              id.includes('/node_modules/react/') ||
              id.includes('/node_modules/react-dom/') ||
              id.includes('/node_modules/scheduler/')
            ) {
              return 'vendor-react';
            }
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname || process.cwd(), '.'),
      },
    },
    server: {
      port: 3000,
      strictPort: false,
      allowedHosts: true,
      // HMR is disabled in AI Studio container to prevent WebSocket errors and startup delays.
      hmr: false,
      watch: null,
    },
    preview: {
      port: 3000,
      allowedHosts: true,
    },
  };
});

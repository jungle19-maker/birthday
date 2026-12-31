import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: false,
  },
  build: {
    chunkSizeWarningLimit: 900,
    target: 'es2020',
    minify: 'esbuild',
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'three-core': ['three', '@react-three/fiber'],
          'three-drei': ['@react-three/drei'],
          'three-fx': ['@react-three/postprocessing', 'postprocessing'],
          motion: ['framer-motion'],
          'story-scroll': ['gsap', 'lenis'],
        },
      },
    },
  },
});

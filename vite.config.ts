import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: 'public',
  assetsInclude: ['**/*.glb', '**/*.gltf', '**/*.fbx'],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2022',
    minify: 'esbuild',
    sourcemap: false,
    cssCodeSplit: true,
    copyPublicDir: true,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/')) {
            return 'vendor-three';
          }
          if (id.includes('node_modules/@supabase/')) {
            return 'vendor-supabase';
          }
          if (id.includes('node_modules/@capacitor/')) {
            return 'vendor-capacitor';
          }
          return undefined;
        },
      },
    },
  },
});

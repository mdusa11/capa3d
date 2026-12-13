import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// Dos entradas: el panel (index.html) y el catálogo público (catalogo.html), con bundles separados.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { rollupOptions: { input: { main: 'index.html', catalogo: 'catalogo.html' }, output: { manualChunks: { react: ['react', 'react-dom'] } } } },
})

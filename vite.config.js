import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// Tres entradas: el panel (index.html), el catálogo público (catalogo.html) y el seguimiento para el cliente (seguimiento.html), con bundles separados.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { rollupOptions: { input: { main: 'index.html', catalogo: 'catalogo.html', seguimiento: 'seguimiento.html' }, output: { manualChunks: { react: ['react', 'react-dom'] } } } },
})

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// base './' permite publicar en GitHub Pages (https://usuario.github.io/repositorio/)
export default defineConfig({
  base: './',
  plugins: [vue()],
})


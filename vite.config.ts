import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base: './' → uygulama herhangi bir alt klasörden de statik olarak açılabilir
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})

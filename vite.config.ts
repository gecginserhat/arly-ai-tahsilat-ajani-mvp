import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base: './' → uygulama herhangi bir alt klasörden de statik olarak açılabilir
export default defineConfig({
  base: './',
  plugins: [react()],
  assetsInclude: ['**/*.csv', '**/*.xlsx', 'src/samples/*.txt'],
})

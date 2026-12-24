import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base: './' → uygulama herhangi bir alt klasörden de statik olarak açılabilir
export default defineConfig({
  base: './',
  plugins: [react(), {
    // Güvenlik politikası yalnız geliştirme sunucusunda kaldırılır (canlı yenileme bağlantı ister); derlenen sayfada kalır
    name: 'gelistirmede-csp-yok',
    apply: (_, { command, isPreview }) => command === 'serve' && !isPreview,
    transformIndexHtml: (html) => html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, ''),
  }],
  build: { modulePreload: { polyfill: false } },
  assetsInclude: ['**/*.csv', '**/*.xlsx', 'src/samples/*.txt'],
})

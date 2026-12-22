import { defineConfig, type PluginOption } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

/** `--mode single` produit une page unique, sans multijoueur, pratique pour une démo. */
export default defineConfig(({ mode }) => {
  const single = mode === 'single'
  const plugins: PluginOption[] = [vue()]
  if (single) plugins.push(viteSingleFile())
  else plugins.push(VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['icon.svg'],
    manifest: {
      name: 'Noctiluque', short_name: 'Noctiluque', lang: 'fr', display: 'standalone', orientation: 'any',
      description: 'Jeu de déduction : éclairez la fosse, trouvez les créatures cachées.',
      theme_color: '#0b5560', background_color: '#0b5560',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
  }))
  return {
    plugins,
    define: { __SINGLE__: JSON.stringify(single) },
    build: { outDir: single ? 'dist-single' : 'dist', assetsInlineLimit: single ? 1e8 : 4096 },
    server: { fs: { allow: ['..'] }, proxy: { '/api': 'http://localhost:3001' } },
  }
})

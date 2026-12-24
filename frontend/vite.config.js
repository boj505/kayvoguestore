import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createHash } from 'node:crypto'

// The WordPress shell loads one release at a time. Only the Vercel production
// build publishes the manifest. The installable package has its own fallback.
const storefrontRelease = {
  name: 'kayvogue-release',
  apply: (_, env) => env.command === 'build' && env.mode === 'production',
  generateBundle: {
    order:'post',
    handler(_, bundle) {
      const find = file => {
        if (!file) throw new Error('Missing storefront asset')
        const bytes = file.type === 'chunk' ? file.code : file.source
        return {file:file.fileName, integrity:'sha384-' + createHash('sha384').update(bytes).digest('base64')}
      }
      const files = Object.values(bundle)
      const js = find(files.find(file => file.type === 'chunk' && file.isEntry))
      const css = find(files.find(file => file.fileName.endsWith('.css')))
      this.emitFile({type:'asset',fileName:'assets/kayvogue.json',
        source:JSON.stringify({version:1, js, css})})
    }
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), storefrontRelease],
  build: {cssCodeSplit:false},
  experimental: {
    renderBuiltUrl(filename) {
      if (/^assets\/.*\.(jpg|jpeg|webp|png|avif|svg)$/i.test(filename)) {
        return '//kayvoguestore.vercel.app/' + filename
      }
    }
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
        secure: false,
      },
    },
  },
})

import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 660,
    rollupOptions: { output: { manualChunks: {
      three: ['three'], socket: ['socket.io-client']
    } } }
  },
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/saves/**', '**/.scratch/**'] },
    watch: { ignored: ['**/saves/**','**/.scratch/**','**/.cache/**','**/dist-server/**'] }
  },
})

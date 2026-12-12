import { defineConfig } from 'wxt'
import { NAME } from './src/lib/config'
export default defineConfig({
  srcDir: 'src',
  manifestVersion: 3,
  manifest: {
    name: NAME,
    description: 'Review finished chess games with Stockfish running locally in your browser.',
    permissions: ['storage'],
    host_permissions: ['https://api.chess.com/*'],
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" }
  }
})

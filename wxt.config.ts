import { defineConfig } from 'wxt'
import { NAME, AI_ORIGIN } from './src/lib/config'
export default defineConfig({
  srcDir: 'src',
  manifestVersion: 3,
  hooks: {
    'build:manifestGenerated': (_, manifest) => {
      if (manifest.action) manifest.action.default_title = NAME
    },
  },
  manifest: {
    cross_origin_embedder_policy: { value: 'require-corp' },
    cross_origin_opener_policy: { value: 'same-origin' },
    name: NAME,
    icons: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
    action: { default_title: NAME },
    description: 'Free chess study: review your finished games and practice your openings, with Stockfish running locally in your browser.',
    permissions: ['storage', 'alarms'],
    host_permissions: ['https://api.chess.com/*', 'https://lichess.org/*'],
    optional_host_permissions: [AI_ORIGIN],
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
  },
})

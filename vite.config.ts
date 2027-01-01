import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** A secret key in a public website would give every visitor full access, so such a build must fail. */
function refuseSecretKey(key: string) {
  let role = ''
  try {
    role = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString()).role
  } catch {
    /* not a JWT: the newer sb_publishable_ / sb_secret_ keys */
  }
  if (key.startsWith('sb_secret_') || role === 'service_role')
    throw new Error('VITE_SUPABASE_ANON_KEY holds a SECRET key. Use the anon / publishable key instead.')
}

const policy = (rules: Record<string, string>) =>
  Object.entries({ 'default-src': "'none'", 'base-uri': "'none'", 'form-action': "'none'", ...rules }).map((r) => r.join(' ')).join('; ')
const addPolicy = (html: string, csp: string) => html.replace('<meta charset="utf-8" />', `$&\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`)

/** GitHub Pages can't send security headers, so the page carries its own rules: it may talk to the configured Supabase project only. */
const livePolicy = (supabaseUrl: string): Plugin => ({
  name: 'folio-policy',
  apply: 'build',
  transformIndexHtml: (html) =>
    addPolicy(html, policy({ 'script-src': "'self'", 'style-src': "'self'", 'font-src': "'self'", 'img-src': "'self' data:", 'connect-src': supabaseUrl ? new URL(supabaseUrl).origin : "'none'" })),
})

/** The preview is one file that opens with a double click. Its rules forbid every network connection. */
const oneFile = (): Plugin => ({
  name: 'folio-one-file',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['index.html']
    if (page?.type !== 'asset') return
    let html = addPolicy(String(page.source), policy({ 'script-src': "'unsafe-inline'", 'style-src': "'unsafe-inline'", 'font-src': 'data:', 'img-src': 'data:', 'connect-src': "'none'" }))
    for (const [name, file] of Object.entries(bundle)) {
      if (file.type === 'chunk') {
        html = html.replace(new RegExp(`\\s*<script[^>]*${file.fileName}[^>]*></script>`), '').replace('</body>', () => `<script type="module">${file.code.replace(/<\/(script)/gi, '<\\/$1')}</script>\n  </body>`)
        delete bundle[name]
      } else if (name.endsWith('.css')) {
        html = html.replace(new RegExp(`<link[^>]*${name}[^>]*>`), () => `<style>${String(file.source)}</style>`)
        delete bundle[name]
      } else if (name.endsWith('.svg')) {
        html = html.replaceAll(`./${name}`, `data:image/svg+xml;base64,${Buffer.from(file.source).toString('base64')}`)
        delete bundle[name]
      }
    }
    page.source = html
    page.fileName = 'Folio-Admin-Preview.html'
  },
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const preview = mode === 'preview'
  refuseSecretKey(env.VITE_SUPABASE_ANON_KEY ?? '')
  return {
    // https://<github-username>.github.io/folio-admin/
    base: preview ? './' : (env.VITE_BASE ?? '/folio-admin/'),
    resolve: { alias: { '#backend': fileURLToPath(new URL(preview ? './src/demo/backend.tsx' : './src/backend/supabase.tsx', import.meta.url)) } },
    plugins: [react(), preview ? oneFile() : livePolicy(env.VITE_SUPABASE_URL ?? '')],
    build: { assetsInlineLimit: preview ? Number.MAX_SAFE_INTEGER : 0, sourcemap: false, modulePreload: { polyfill: false }, outDir: preview ? 'dist-preview' : 'dist', emptyOutDir: true },
  }
})

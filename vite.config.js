import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import viteCompression from 'vite-plugin-compression'
import { visualizer } from 'rollup-plugin-visualizer'

// Integration layer only: scopes each portfolio's global CSS to its own wrapper so the two
// sites cannot restyle each other. No source line of either portfolio is changed.
const GRAPHIC = '.graphic-root'
const ORIGINAL = '.original-root'
const ROOT_LIKE = /^(:root|html|body)(?![a-z0-9_-])/i

const scopeSelector = (raw, mode) => {
  const s = raw.trim()
  if (!s || s.startsWith(GRAPHIC) || s.startsWith(ORIGINAL)) return s
  if (mode === 'original') return ROOT_LIKE.test(s) ? s : `${ORIGINAL} ${s}`
  // The drawer portals its close button straight onto <body>, outside .graphic-root, so its
  // `body > .project-detail-screen__close` rules must stay exactly as written to match it.
  if (s.startsWith('body > .project-detail-screen__close')) return s
  // Graphic variables also reach the close button that the drawer portals onto <body>.
  if (s === ':root') return `${GRAPHIC}, .project-detail-screen__close`
  if (ROOT_LIKE.test(s)) return s.replace(ROOT_LIKE, GRAPHIC)
  if (s.startsWith('.js ')) return `${GRAPHIC}.js ${s.slice(4)}`
  return `${GRAPHIC} ${s}`
}

const scopeCss = () => ({
  postcssPlugin: 'scope-integrated-portfolios',
  Once(root, { result }) {
    const from = (result.opts.from || '').split('?')[0].split(String.fromCharCode(92)).join('/')
    const mode = from.includes('/src/graphic-portfolio/') && from.endsWith('.css')
      ? 'graphic'
      : from.endsWith('/src/css/style.css') ? 'original' : null
    if (!mode) return
    root.walkRules(rule => {
      const parent = rule.parent
      if (parent && parent.type === 'atrule' && parent.name.toLowerCase().endsWith('keyframes')) return
      // GraphicHeader measures --header-height onto <html>; a wrapper default of 0px would override it.
      if (mode === 'graphic' && rule.selectors.includes(':root')) {
        rule.walkDecls('--header-height', decl => decl.remove())
      }
      rule.selectors = rule.selectors.map(selector => scopeSelector(selector, mode))
    })
  },
})
scopeCss.postcss = true

// Split heavy third-party libraries into their own long-cacheable chunks.
const manualChunks = (id) => {
  if (!id.includes('node_modules')) return undefined
  if (id.includes('/three/')) return 'vendor-three'
  if (id.includes('/gsap/')) return 'vendor-gsap'
  if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) return 'vendor-react'
  return 'vendor'
}

// Build-only extras. Compression writes .gz/.br copies next to the built files (hosts that
// compress automatically simply ignore them); the analyzer runs only with ANALYZE=1.
const buildPlugins = [
  viteCompression({ algorithm: 'gzip', ext: '.gz', threshold: 1024, deleteOriginFile: false }),
  viteCompression({ algorithm: 'brotliCompress', ext: '.br', threshold: 1024, deleteOriginFile: false }),
]
if (process.env.ANALYZE) {
  buildPlugins.push(visualizer({ filename: 'dist/stats.html', gzipSize: true, brotliSize: true }))
}

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react(), ...(command === 'build' ? buildPlugins : [])],
  css: { postcss: { plugins: [scopeCss()] } },
  build: {
    cssCodeSplit: true,
    sourcemap: false,
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: { manualChunks },
    },
  },
}))

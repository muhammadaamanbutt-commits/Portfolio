import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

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

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  css: { postcss: { plugins: [scopeCss()] } },
})

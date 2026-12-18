import { useEffect, useRef, useState } from 'react'
export default function GraphicHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const headerRef = useRef(null)
  useEffect(() => { const close = e => { if (e.key === 'Escape') setMenuOpen(false) }; document.addEventListener('keydown', close); return () => document.removeEventListener('keydown', close) }, [])
  // Publish the real header height (incl. safe-area padding and the open mobile menu) so the
  // hero, portrait and scroll-padding offsets in styles.css never rely on guessed pixel values.
  useEffect(() => {
    const header = headerRef.current
    if (!header) return undefined
    const root = document.documentElement
    const sync = () => root.style.setProperty('--header-height', `${Math.round(header.getBoundingClientRect().height)}px`)
    sync()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', sync)
      return () => window.removeEventListener('resize', sync)
    }
    const observer = new ResizeObserver(sync)
    observer.observe(header)
    return () => observer.disconnect()
  }, [])
  const closeMenu = () => setMenuOpen(false)
  return <><a className="skip-link" href="#main">Skip to content</a><header className="site-header" id="top" ref={headerRef}><nav className={`nav container${menuOpen ? ' is-open' : ''}`} aria-label="Primary navigation"><a className="nav-logo" href="#top" onClick={closeMenu}>AAMAN BUTT</a><button className="nav-toggle" type="button" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="primaryMenu" onClick={() => setMenuOpen(v => !v)}><svg className="menu-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 7h18M3 17h18" /></svg><svg className="close-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19" /></svg></button><ul className="nav-links" id="primaryMenu"><li><a href="#work" onClick={closeMenu}>Work</a></li><li><a href="#contact" onClick={closeMenu}>Contact</a></li></ul></nav></header></>
}

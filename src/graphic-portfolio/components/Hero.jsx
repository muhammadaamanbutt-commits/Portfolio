import { useEffect, useRef } from 'react'
const names = ['Aaman', 'Butt']
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

// Same scramble as before (timing, glyph sequence, reveal order), but it writes straight to the
// two text nodes and only when the text actually changes, so React never re-renders per frame.
function ScrambleHeadline() {
  const lineRefs = useRef([null, null])
  useEffect(() => {
    const nodes = lineRefs.current.map(el => el && el.firstChild)
    const write = lines => lines.forEach((text, i) => { const node = nodes[i]; if (node && node.nodeValue !== text) node.nodeValue = text })
    const restore = () => write(names)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0, start = 0, lastTick = -1
    const animate = time => {
      if (!start) start = time
      const elapsed = time - start
      if (elapsed >= 1100) { restore(); return }
      const tick = Math.floor(elapsed / 60)
      if (tick !== lastTick || elapsed >= 320) {
        lastTick = tick
        write(names.map((name, line) => [...name].map((letter, index) => {
          if (!index || elapsed >= 320 + (index / (name.length - 1)) * 680) return letter
          let glyph = alphabet[(tick * 7 + index * 5 + line * 11) % alphabet.length]
          if (glyph === letter) glyph = alphabet[(alphabet.indexOf(glyph) + 1) % alphabet.length]
          return glyph
        }).join('')))
      }
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => { cancelAnimationFrame(frame); restore() }
  }, [])
  return <><span className="visually-hidden">Aaman Butt</span><span className="headline-line" aria-hidden="true" ref={el => { lineRefs.current[0] = el }}>{names[0]}</span><span className="headline-line accent" aria-hidden="true" ref={el => { lineRefs.current[1] = el }}>{names[1]}</span></>
}

// The hero is a fixed layer behind the opaque gallery. Once the gallery fully covers it we hide it,
// so it can never bleed through during fast scrolls, and we skip painting it while it is off screen.
// The content fades (data-reveal elements) are driven from the same cover check instead of AOS:
// AOS can't track a fixed element and would remove its animate class again on scroll-back.
function useHeroCoverGuard(heroRef) {
  useEffect(() => {
    const hero = heroRef.current
    if (!hero) return
    let raf = 0, covered = null, gallery = null, initRaf = 0
    const items = hero.querySelectorAll('[data-reveal]')
    const setVisible = on => items.forEach(el => {
      const delay = Number(el.dataset.revealDelay || 0)
      el.style.transition = on ? `opacity 650ms ease ${delay}ms` : 'opacity 200ms ease 0ms'
      el.style.opacity = on ? '1' : '0'
    })
    const update = () => {
      raf = 0
      if (!gallery || !gallery.isConnected) gallery = document.querySelector('.gallery')
      if (!gallery) return
      const isCovered = gallery.getBoundingClientRect().top <= 0
      if (isCovered === covered) return
      covered = isCovered
      hero.style.visibility = isCovered ? 'hidden' : ''
      setVisible(!isCovered)
    }
    const schedule = () => { if (!raf) raf = requestAnimationFrame(update) }
    // Start hidden, then fade in on the next frames so the load animation still plays.
    items.forEach(el => { el.style.transition = 'none'; el.style.opacity = '0' })
    initRaf = requestAnimationFrame(() => { initRaf = requestAnimationFrame(update) })
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    window.addEventListener('orientationchange', schedule, { passive: true })
    return () => {
      if (raf) cancelAnimationFrame(raf)
      if (initRaf) cancelAnimationFrame(initRaf)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('orientationchange', schedule)
      hero.style.visibility = ''
      items.forEach(el => { el.style.transition = ''; el.style.opacity = '' })
    }
  }, [heroRef])
}

// Own compositing layer + paint containment so scrolling the page never repaints the hero.
const heroLayerStyle = { willChange: 'transform', transform: 'translateZ(0)', contain: 'layout paint', backfaceVisibility: 'hidden' }

export default function Hero() {
  const heroRef = useRef(null)
  useHeroCoverGuard(heroRef)
  return <section className="hero" aria-labelledby="hero-title" ref={heroRef} style={heroLayerStyle}><div className="hero-bg" aria-hidden="true"><div className="tint" /><div className="halo" /><div className="portrait-stage"><img className="hero-portrait" src="/hero-portrait.webp" alt="" fetchPriority="high" decoding="async" /></div><div className="vignette" /><div className="grain" /></div><div className="hero-content container"><h1 className="hero-headline" id="hero-title"><ScrambleHeadline /></h1><p className="hero-sub" data-reveal data-reveal-delay="0">I’m Aaman Butt—a graphic designer creating visual identities, packaging, and editorial systems for brands that refuse to blend in.</p><a href="#work" className="hero-cta" data-reveal data-reveal-delay="120"><span>Explore the Work</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M7 17L17 7M17 7H9M17 7V15" /></svg></a><div className="hero-bottom-row"><div className="featured" data-reveal data-reveal-delay="240"><div className="featured-swatch" aria-hidden="true" /><div className="featured-text"><p className="label">Selected Work</p><p className="desc">A visual system built to travel<br />Identity design · Digital design · Social applications</p></div></div><div className="badge" data-reveal data-reveal-delay="360"><svg className="ring" viewBox="0 0 120 120" aria-hidden="true"><defs><path id="ringPath" d="M60,60 m-50,0 a50,50 0 1,1 100,0 a50,50 0 1,1 -100,0" /></defs><text fontFamily="Space Grotesk, sans-serif" fontSize="9" letterSpacing="2" fill="#f3e2b8"><textPath href="#ringPath">VIEW REEL • VIEW REEL • VIEW REEL • </textPath></text></svg><a className="badge-play" href="#work" aria-label="View selected work"><svg viewBox="0 0 24 24" fill="#12060a" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></a></div><div className="signature" data-reveal data-reveal-delay="480"><svg viewBox="0 0 220 80" fill="none" stroke="#f3e2b8" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M10,55 C 28,15 45,85 62,42 C 80,-2 98,72 116,32 C 132,-2 148,60 166,26 C 178,4 190,18 208,10" /></svg><p className="role">Graphic Designer</p><p className="role-desc">Identity systems and print-to-digital campaigns for emerging brands.</p></div></div></div></section>
}

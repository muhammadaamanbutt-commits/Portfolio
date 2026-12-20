import { useRef, useEffect } from 'react'
import GraphicHeader from '../graphic-portfolio/components/GraphicHeader'
import Hero from '../graphic-portfolio/components/Hero'
import ProjectGallery from '../graphic-portfolio/components/ProjectGallery'
import GraphicFooter from '../graphic-portfolio/components/GraphicFooter'

import '../graphic-portfolio/styles.css'
import '../graphic-portfolio/index.css'
import '../graphic-portfolio/hallway-mode.css'
import '../graphic-portfolio/hallway-scene.css'
import '../graphic-portfolio/project-drawer.css'
import '../integration.css'

// Same behaviour as the graphic site's own ScrollProgress, measured against this section only.
function ScrollProgress({ rootRef }) {
  const barRef = useRef(null)

  useEffect(() => {
    const root = rootRef.current
    const bar = barRef.current
    if (!root || !bar) return undefined
    let frame = 0
    let lastProgress = null
    let lastActive = null
    const render = () => {
      frame = 0
      const rect = root.getBoundingClientRect()
      const range = rect.height - window.innerHeight
      const progress = range > 0 ? Math.min(1, Math.max(0, -rect.top / range)) : 0
      if (progress !== lastProgress) {
        bar.style.transform = `scaleX(${progress})`
        lastProgress = progress
      }
      const active = rect.top <= 0 && rect.bottom > 0
      if (active !== lastActive) {
        bar.classList.toggle('is-active', active)
        lastActive = active
      }
    }
    const update = () => {
      if (!frame) frame = requestAnimationFrame(render)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update, { passive: true })
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [rootRef])

  return <div className="scroll-progress" ref={barRef} aria-hidden="true" />
}

function GraphicPortfolioSection() {
  const rootRef = useRef(null)

  // Decide where the hero sticks. If it fits under the navbar it sticks right below it; if it is
  // taller than the screen it sticks higher up (negative offset), so the whole hero scrolls into
  // view first and only then does the gallery overlap it.
  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    const header = root.querySelector('.site-header')
    const hero = root.querySelector('.hero')
    if (!header || !hero) return undefined

    // Small-viewport height probe: stays steady while mobile browser toolbars show and hide.
    const probe = document.createElement('div')
    probe.setAttribute('aria-hidden', 'true')
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none'
    document.body.appendChild(probe)

    const sync = () => {
      const viewport = probe.getBoundingClientRect().height || window.innerHeight
      const headerHeight = header.getBoundingClientRect().height
      const heroHeight = hero.offsetHeight
      root.style.setProperty('--hero-top', `${Math.round(Math.min(headerHeight, viewport - heroHeight))}px`)
    }
    sync()

    window.addEventListener('resize', sync)
    let observer
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(sync)
      observer.observe(header)
      observer.observe(hero)
    }
    return () => {
      window.removeEventListener('resize', sync)
      if (observer) observer.disconnect()
      probe.remove()
    }
  }, [])

  return (
    <div id="graphicdesign" className="graphic-root js" ref={rootRef}>
      <ScrollProgress rootRef={rootRef} />
      <GraphicHeader />
      <main className="graphic-main" id="graphic-main" tabIndex="-1">
        <Hero />
        <ProjectGallery />
      </main>
      <GraphicFooter />
    </div>
  )
}

export default GraphicPortfolioSection

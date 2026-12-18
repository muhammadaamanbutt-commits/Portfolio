import { useEffect, useRef } from 'react'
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
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const rect = root.getBoundingClientRect()
        const range = rect.height - window.innerHeight
        const progress = range > 0 ? Math.min(1, Math.max(0, -rect.top / range)) : 0
        bar.style.transform = `scaleX(${progress})`
        bar.classList.toggle('is-active', rect.top <= 0 && rect.bottom > 0)
      })
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [rootRef])

  return <div className="scroll-progress" ref={barRef} aria-hidden="true" />
}

function GraphicPortfolioSection() {
  const rootRef = useRef(null)

  // GraphicHeader's skip link targets #main, which is the original portfolio's content column.
  useEffect(() => {
    const skip = rootRef.current?.querySelector('.skip-link')
    if (skip) skip.setAttribute('href', '#graphic-main')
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

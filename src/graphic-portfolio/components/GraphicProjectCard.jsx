import { useEffect, useState } from 'react'
import ComparisonSlider from './ComparisonSlider.jsx'
const TOUCH_QUERY = '(hover: none), (pointer: coarse), (pointer: none)'
export default function GraphicProjectCard({ project }) {
  const [isComparing, setIsComparing] = useState(false)
  // Reactive so hybrid laptops / convertibles and devtools device emulation update without a reload.
  const [isTouch, setIsTouch] = useState(() => typeof window !== 'undefined' && window.matchMedia(TOUCH_QUERY).matches)
  useEffect(() => {
    const query = window.matchMedia(TOUCH_QUERY)
    const sync = () => { setIsTouch(query.matches); setIsComparing(false) }
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])
  // Text on the left enters from the left (fade-right); text on the right (reverse) enters from the right (fade-left).
  const infoAnimation = project.reverse ? 'fade-left' : 'fade-right'
  return <article className={`poster-panel ${project.theme}${project.reverse ? ' reverse' : ''}`} aria-labelledby={`${project.id}-title`}><div className="poster-layout container"><div className="poster-info" data-aos={infoAnimation} data-aos-duration="500"><span className="poster-ghost" aria-hidden="true">{project.ghost}</span><p className="poster-index">{project.number}</p><span className="poster-tag">{project.category}</span><h3 id={`${project.id}-title`}>{project.title}</h3><p>{project.description}</p></div><div className={`poster-stage${isComparing ? ' is-comparing' : ''}`} onMouseEnter={() => { if (!isTouch) setIsComparing(true) }} onMouseLeave={() => { if (!isTouch) setIsComparing(false) }} onClick={event => { if (isTouch && !event.target.closest('.comparison-slider')) setIsComparing(value => !value) }}><figure className="poster-frame"><img src={project.image} alt={`${project.title} project artwork`} loading="lazy" decoding="async" /><figcaption className="poster-caption">{project.caption}{isTouch && <span className="poster-caption__hint">Tap artwork to compare</span>}</figcaption><ComparisonSlider before={project.alternateImage} after={project.image} beforeAlt={`${project.title} ${project.alternateLabel} variant`} afterAlt={`${project.title} ${project.primaryLabel} edition`} beforeLabel={project.alternateLabel} afterLabel={project.primaryLabel} /></figure></div></div></article>
}

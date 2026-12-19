import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import {
  canRunHallway,
  getHallwayProfile,
  reportHallwayFallback,
  setUserHallwayMode,
  subscribeHallwayProfile,
} from './hallwayProfile.js'
import '../hallway-mode.css'
import '../poster-menu.css'

const PROJECTS = [
  { id: 'nightpulse', number: '01', title: 'NightPulse' },
  { id: 'ember-ash', number: '02', title: 'Ember & Ash' },
  { id: 'ferro-coffee', number: '03', title: 'Ferro Coffee' },
]

// Kick off chunk download immediately at module evaluation on capable desktops (high tier) to avoid a React-mount waterfall.
// Touch tiers never preload here: they load on approach (see HallwayExperience below) to save mobile data.
const loadHallwayScene = () => import('./HallwayScene.jsx')
{
  const initial = getHallwayProfile()
  if (initial.enabled && initial.tier === 'high') loadHallwayScene()
}
const HallwayScene = lazy(loadHallwayScene)

// Structural stage shell matches HallwayScene geometry so Suspense / approach-loading has zero layout shift or blank collapse.
function HallwayShell({ shellRef, touch = false }) {
  return (
    <section className={touch ? 'hallway-preview hallway-preview--touch' : 'hallway-preview'} ref={shellRef} aria-label="Interactive three-dimensional portfolio gallery">
      <div className="hallway-preview__stage">
        <div className="hallway-preview__heading">
          <span className="hallway-preview__eyebrow">THE EXHIBITION · 01—03</span>
          <p>{touch ? 'Swipe to move through the gallery. Tap a framed work to take a closer look.' : 'Scroll to move through the gallery. Select a framed work to take a closer look.'}</p>
        </div>
        <div className="hallway-scene" aria-hidden="true" />
        <div className="hallway-progress" aria-hidden="true"><span className="hallway-progress__fill" /></div>
        <div className="hallway-preview__controls" aria-hidden="true">
          <div className="hallway-preview__caption">
            <div className="poster-menu">
              <span className="hallway-project-button poster-menu__trigger">
                <span className="poster-menu__count">{String(PROJECTS.length).padStart(2, '0')}</span>
                POSTERS
                <svg className="poster-menu__chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false"><path d="M2 8l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
            </div>
          </div>
          <span className="hallway-preview__hint">{touch ? 'SWIPE UP TO EXPLORE ↓' : 'SCROLL TO EXPLORE ↓'}</span>
        </div>
      </div>
    </section>
  )
}

// Visitor-controlled switch between the 3D hallway and the 2D list (persisted by hallwayProfile.js).
function ModeToggle({ is3d, onToggle }) {
  return (
    <div className="hallway-mode-bar">
      <button type="button" className="hallway-mode-toggle" onClick={onToggle}>
        {is3d ? 'View as list' : 'View in 3D'} <span aria-hidden="true">{is3d ? '☰' : '↗'}</span>
      </button>
    </div>
  )
}

// Memoized so parent drawer state changes in ProjectGallery never re-render the hallway wrapper.
const HallwayExperience = memo(function HallwayExperience({ onProjectSelect, onSceneReady }) {
  const [profile, setProfile] = useState(getHallwayProfile)
  const [approached, setApproached] = useState(false)
  const shellRef = useRef(null)

  useEffect(() => {
    const update = next => {
      if (next.enabled && next.tier === 'high') loadHallwayScene()
      setProfile(next)
    }
    update(getHallwayProfile())
    return subscribeHallwayProfile(update)
  }, [])

  // Touch tiers: import the scene only when the section is within ~1.5 viewports of the screen.
  const needsApproach = profile.enabled && profile.touch
  useEffect(() => {
    if (!needsApproach || approached) return undefined
    const el = shellRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      loadHallwayScene()
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setApproached(true)
      return undefined
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        loadHallwayScene()
        setApproached(true)
      }
    }, { rootMargin: '250% 0px' })
    observer.observe(el)
    return () => observer.disconnect()
  }, [needsApproach, approached])

  const handleFallback = useCallback(reason => reportHallwayFallback(reason), [])
  const handleToggle = useCallback(() => {
    setUserHallwayMode(getHallwayProfile().enabled ? '2d' : '3d')
  }, [])

  // Toggle is shown on touch devices, and wherever a visitor has opted out of 3D on a device that could run it.
  const showToggle = profile.enabled ? profile.touch : canRunHallway()

  if (!profile.enabled) {
    return (
      <>
        {showToggle && <ModeToggle is3d={false} onToggle={handleToggle} />}
        <section className="hallway-2d" aria-label="Selected projects" data-hallway-reason={profile.reason}>
          <div className="hallway-2d__intro">
            <span className="hallway-2d__eyebrow">THE EXHIBITION · 01—03</span>
            <p>A considered view of selected work. Choose a project to explore its details.</p>
          </div>
          <nav className="hallway-2d__projects" aria-label="Choose a project">
            {PROJECTS.map(project => (
              <button type="button" key={project.id} aria-label={`Open ${project.title} project details`} onClick={() => onProjectSelect(project.id)}>
                <span>{project.number}</span>
                {project.title}
                <span aria-hidden="true">↗</span>
              </button>
            ))}
            <a className="hallway-2d__contact" href="mailto:muhammadaamanbutt@gmail.com" aria-label="Contact the designer by email">GET IN TOUCH <span aria-hidden="true">↗</span></a>
          </nav>
        </section>
      </>
    )
  }

  const scene = needsApproach && !approached
    ? <HallwayShell shellRef={shellRef} touch={profile.touch} />
    : (
      <Suspense fallback={<HallwayShell touch={profile.touch} />}>
        <HallwayScene
          key={profile.tier}
          profile={profile}
          onProjectSelect={onProjectSelect}
          onSceneReady={onSceneReady}
          onFallback={handleFallback}
        />
      </Suspense>
    )

  return (
    <>
      {showToggle && <ModeToggle is3d onToggle={handleToggle} />}
      {scene}
    </>
  )
})

export default HallwayExperience

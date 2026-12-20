import { useCallback, useRef, useState } from 'react'
import projects from '../data/projects.js'
import GraphicProjectCard from './GraphicProjectCard.jsx'
import ProjectDetailDrawer from './ProjectDetailDrawer.jsx'
import HallwayExperience from './HallwayExperience.jsx'
import '../hallway-scene.css'
import '../project-drawer.css'

export default function ProjectGallery() {
  const [activeSelection, setActiveSelection] = useState(null)
  const sceneNavigationRef = useRef(null)
  const selectionSequenceRef = useRef(0)
  const setSceneNavigation = useCallback(actions => { sceneNavigationRef.current = actions }, [])

  const openProject = useCallback((projectId, originRect = null, visibleImage = null) => {
    const project = projects.find(item => item.id === projectId)
    if (project) sceneNavigationRef.current?.setPaused?.(true)
    if (project) setActiveSelection({
      project,
      originRect,
      initialImage: visibleImage || project.image,
      key: ++selectionSequenceRef.current,
    })
  }, [])

  const closeProject = useCallback(() => {
    setActiveSelection(null)
    sceneNavigationRef.current?.setPaused?.(false)
    sceneNavigationRef.current?.resetFocus()
  }, [])

  const navigateProject = useCallback(project => {
    setActiveSelection({
      project,
      originRect: null,
      initialImage: project.image,
      key: ++selectionSequenceRef.current,
    })
  }, [])

  return (
    <section className="gallery" id="work" aria-labelledby="work-title" tabIndex="-1">
      <h2 id="work-title" className="visually-hidden">Selected work</h2>
      <HallwayExperience onProjectSelect={openProject} onSceneReady={setSceneNavigation} />
      {projects.map((project, index) => (
        <div
          className={`project-card-entry${index === projects.length - 1 ? ' project-card-entry--last' : ''}`}
          key={project.id}
        >
          <GraphicProjectCard project={project} />
        </div>
      ))}
      <ProjectDetailDrawer
        key={activeSelection?.key ?? 'closed'}
        project={activeSelection?.project ?? null}
        originRect={activeSelection?.originRect ?? null}
        initialImage={activeSelection?.initialImage ?? null}
        projects={projects}
        onClose={closeProject}
        onNavigate={navigateProject}
      />
    </section>
  )
}

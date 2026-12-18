import { useEffect } from 'react'
import GraphicHeader from './components/GraphicHeader.jsx'
import Hero from './components/Hero.jsx'
import ProjectGallery from './components/ProjectGallery.jsx'
import GraphicFooter from './components/GraphicFooter.jsx'
import './styles.css'
function ScrollProgress() {
  useEffect(() => {
    document.documentElement.classList.add('js');
    const bar = document.querySelector('.scroll-progress'); let frame = 0
    const update = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { const range = document.documentElement.scrollHeight - window.innerHeight; const progress = range > 0 ? Math.min(1, Math.max(0, window.scrollY / range)) : 0; if (bar) bar.style.transform = `scaleX(${progress})` }) }
    update(); window.addEventListener('scroll', update, { passive: true }); window.addEventListener('resize', update, { passive: true })
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [])
  return <div className="scroll-progress" aria-hidden="true" />
}
export default function App() { return <><ScrollProgress /><GraphicHeader /><main id="main" tabIndex="-1"><Hero /><ProjectGallery /></main><GraphicFooter /></> }
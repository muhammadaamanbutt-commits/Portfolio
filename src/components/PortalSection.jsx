import { useEffect, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import CircleExpansion from './CircleExpansion';

gsap.registerPlugin(ScrollTrigger);

// Portal blocks content - each title is two lines
const BLOCKS = [
  { id: 'block-1', title: ['Web', 'Development'], sub: 'Moodboard / Wireframing / Concepts in Animation / Design / Development' },
  { id: 'block-2', title: ['UI/UX', 'Design'], sub: 'UX Research / Design Concepts / Animation / Webdesign' },
  { id: 'block-3', title: ['Graphic', 'Design'], sub: 'Visual Identity / Packaging / Editorial Design / Brand Systems' },
  { id: 'block-4', title: ['Creative', 'Direction'], sub: 'Art Direction / Typography / Color Theory / Print Design' },
];

function PortalSection() {
  const sectionRef = useRef(null);

  // Staggered reveal of the blocks and crosshair as the section scrolls into view.
  // Skipped entirely when the visitor prefers reduced motion (everything stays visible).
  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return undefined;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap
        .timeline({ scrollTrigger: { trigger: section, start: 'top 80%', end: 'top 20%', scrub: 1 } })
        .from('.portal-block', { opacity: 0, y: 50, stagger: 0.1, duration: 1 })
        .from('.portal-crosshair-h', { scaleX: 0, duration: 0.8 }, '-=0.5')
        .from('.portal-crosshair-v', { scaleY: 0, duration: 0.8 }, '<');
    }, section);
    return () => mm.revert();
  }, []);

  // Content above the portal can change height after load, so re-measure once everything is in.
  useEffect(() => {
    if (document.readyState === 'complete') return undefined;
    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener('load', refresh);
    return () => window.removeEventListener('load', refresh);
  }, []);

  return (
    <section className='portal-section' id='portal' ref={sectionRef} aria-label='Portfolio portal: development and design'>
      <div className='portal-grid'>
        {BLOCKS.map((block) => (
          <div className='portal-block' key={block.id}>
            <h2 className='portal-title'>
              <span>{block.title[0]}</span>
              <span>{block.title[1]}</span>
            </h2>
            <p className='portal-sub'>{block.sub}</p>
          </div>
        ))}
      </div>
      <span className='portal-crosshair-h' aria-hidden='true' />
      <span className='portal-crosshair-v' aria-hidden='true' />
      <CircleExpansion sectionRef={sectionRef} />
    </section>
  );
}

export default PortalSection;

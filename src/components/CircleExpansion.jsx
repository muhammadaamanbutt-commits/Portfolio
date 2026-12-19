import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
// Mobile browser toolbars resize the window while scrolling; that must never re-measure the pin.
ScrollTrigger.config({ ignoreMobileResize: true });

const VOID = '#12060a'; // Site B background
const PARCHMENT = '#f3e2b8';
const CRIMSON = '#e8352f'; // fallback for the accent line of Site B's headline
const PIN_VIEWPORTS = 2.0; // pin length in viewport heights (reduced to 2 scrolls across all screens)
const START_SCALE = 1.25; // size of the name while it is centred on the circle
const TOTAL = 2.75; // timeline length in viewport heights of scroll
const LANDED = 0.9999; // raw scroll progress at which the real headline takes over
const DOT_START_PX = 10; // diameter of the dot before it starts growing

// Timeline units are viewport heights of scroll:
//   0 - 1.0    dot grows into a full-screen circle
//   0.5        name fades in (centred)
//   1.0        'Design Portfolio' label fades in
//   1.75 - 2.75 Site B slides up over the circle while the SAME name moves, scales and
//              recolours into Site B's real headline. At the end the real headline is
//              revealed and the overlay is hidden, so there is only ever one name.
//
// The circle, label and fades keep their scrub smoothing. The name's travel runs on its own
// scroll-locked timeline (scrub: true) so it stays exactly in step with Site B, which scrolls
// natively. Smoothing it made the name trail the page and then drift into place.
//
// On touch devices the page normally scrolls on the browser's compositor thread while GSAP moves
// the overlay on the main thread, so a very hard flick can pull them briefly out of step.
// normalizeScroll routes touch scrolling through the same loop so they can no longer disagree.
function CircleExpansion() {
  const dotRef = useRef(null);
  const nameRef = useRef(null);
  const titleRef = useRef(null);

  useLayoutEffect(() => {
    const dot = dotRef.current;
    const name = nameRef.current;
    const title = titleRef.current;
    // The parent's ref is not attached yet when a child's layout effect runs, so find the
    // section through the DOM instead of through a ref.
    const section = dot ? dot.closest('.portal-section') : null;
    if (!section || !dot || !name || !title) return undefined;
    const html = document.documentElement;
    const lines = name.querySelectorAll('span');

    // The portal section is exactly 100svh, the same unit the curtain uses to pull Site B up.
    // Measuring it (not window.innerHeight) keeps the pin length and Site B's arrival identical
    // even when a phone's toolbar shows or hides.
    const vw = () => section.clientWidth;
    const vh = () => section.offsetHeight;

    const headline = () => document.querySelector('.graphic-root .hero-headline');

    // Make the overlay typeset exactly like Site B's headline.
    const sync = () => {
      const h = headline();
      if (!h) return;
      const cs = getComputedStyle(h);
      name.style.fontSize = cs.fontSize;
      name.style.lineHeight = cs.lineHeight;
      name.style.letterSpacing = cs.letterSpacing;
    };

    // Where the real headline will sit once Site B has slid fully into place (its top at 0).
    // A fixed hero is already viewport-relative. An in-flow hero moves with Site B, so it is
    // measured from Site B's current top, which is 0 at the end of the pin.
    const target = () => {
      sync();
      const h = headline();
      if (!h) return { x: 0, y: 0 };
      const hero = h.closest('.hero');
      const root = h.closest('.graphic-root');
      const hr = h.getBoundingClientRect();
      const fixed = hero ? getComputedStyle(hero).position === 'fixed' : false;
      const rootTop = fixed || !root ? 0 : root.getBoundingClientRect().top;
      return { x: hr.left, y: hr.top - rootTop };
    };

    const start = () => {
      sync();
      return {
        x: (vw() - name.offsetWidth * START_SCALE) / 2,
        y: (vh() - name.offsetHeight * START_SCALE) / 2,
      };
    };

    const accent = () => {
      const a = document.querySelector('.graphic-root .hero-headline .accent');
      return a ? getComputedStyle(a).color : CRIMSON;
    };

    // The dot is built at its FINAL size (a circle that reaches the farthest corner) and is
    // scaled from a small value up to 1. Scaling a tiny element up makes the browser stretch a
    // low-resolution bitmap, which looks pixelated until a resize forces a re-raster. Starting
    // from a large element means the browser only ever shrinks it, so the edge stays sharp.
    const sizeDot = () => {
      const d = Math.ceil(Math.hypot(vw(), vh()) * 1.05);
      dot.style.width = d + 'px';
      dot.style.height = d + 'px';
      dot.style.margin = -d / 2 + 'px 0 0 ' + -d / 2 + 'px';
    };
    const startScale = () => DOT_START_PX / dot.offsetWidth;

    // Re-size the dot before every ScrollTrigger measurement (resize, font load, refresh).
    sizeDot();
    ScrollTrigger.addEventListener('refreshInit', sizeDot);

    const mm = gsap.matchMedia();
    mm.add(
      { reduce: '(prefers-reduced-motion: reduce)', motion: '(prefers-reduced-motion: no-preference)' },
      (context) => {
        if (context.conditions.reduce) {
          // Static final state: full dark circle and label; Site B shows its own headline.
          const applyFinal = () => {
            sizeDot();
            gsap.set(dot, { scale: 1, backgroundColor: VOID });
            gsap.set(title, { opacity: 1 });
          };
          applyFinal();
          window.addEventListener('resize', applyFinal);
          return () => window.removeEventListener('resize', applyFinal);
        }

        // Site B is pulled up over the pinned portal (curtain), and its real headline is
        // held back until the overlay name has landed on it.
        html.classList.add('portal-curtain', 'portal-hold-name');

        // Touch devices only: keep native scrolling and the overlay on one clock. Nested scrollable
        // areas (the open nav menu, the hero's overflow fallback) keep scrolling natively.
        const normalized = ScrollTrigger.isTouch ? ScrollTrigger.normalizeScroll({ allowNestedScroll: true }) : null;

        const pinEnd = () => '+=' + vh() * PIN_VIEWPORTS;

        // Circle, label and fades: unchanged, still smoothed.
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: section,
            start: 'top top',
            end: pinEnd,
            pin: true,
            scrub: 0.6,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        tl.fromTo(dot, { scale: startScale }, { scale: 1, duration: 1 }, 0)
          .to(dot, { backgroundColor: VOID, duration: 0.15 }, 0)
          .fromTo(name, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.15 }, 0.5)
          .to(title, { opacity: 1, duration: 0.25 }, 1)
          .to(title, { opacity: 0, duration: 0.35 }, 1.75)
          // Keeps this timeline at its original length so the scroll mapping above is unchanged.
          .set({}, {}, TOTAL);

        // Swap overlay and real headline from the REAL scroll position, never the smoothed one,
        // so a fast fling can neither leave the overlay over the portfolio nor leave a gap.
        const apply = (self) => {
          const p = self.progress;
          const landed = p >= LANDED;
          name.dataset.done = landed || p <= 0.0001 ? 'true' : 'false';
          html.classList.toggle('portal-hold-name', !landed);
          // Hide the mouse spotlight as soon as the circle starts expanding; it comes back
          // if the visitor scrolls back up to the 2x2 grid.
          html.classList.toggle('portal-hide-spotlight', p > 0.005);
        };

        // The name's travel: same path, easing, timing and colour change, but locked 1:1 to scroll.
        const travel = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: section,
            start: 'top top',
            end: pinEnd,
            scrub: true,
            invalidateOnRefresh: true,
            onUpdate: apply,
            onRefresh: apply,
          },
        });

        travel
          .fromTo(
            name,
            { x: () => start().x, y: () => start().y, scale: START_SCALE, transformOrigin: '0 0' },
            { x: () => target().x, y: () => target().y, scale: 1, duration: 1, ease: 'power2.inOut' },
            1.75
          )
          .fromTo(lines[1], { color: PARCHMENT }, { color: accent, duration: 1, ease: 'power2.inOut' }, 1.75);

        // The landing spot depends on the header height and the hero layout. If either settles
        // after the last measurement (fonts, toolbar, hydration), re-measure once, debounced.
        let timer = 0;
        let primed = false;
        const ro = typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => {
              if (!primed) { primed = true; return; }
              clearTimeout(timer);
              timer = setTimeout(() => ScrollTrigger.refresh(), 150);
            })
          : null;
        if (ro) {
          const header = document.querySelector('.graphic-root .site-header');
          const heroContent = document.querySelector('.graphic-root .hero-content');
          if (header) ro.observe(header);
          if (heroContent) ro.observe(heroContent);
        }

        return () => {
          clearTimeout(timer);
          if (ro) ro.disconnect();
          if (normalized) ScrollTrigger.normalizeScroll(false);
          html.classList.remove('portal-curtain', 'portal-hold-name', 'portal-hide-spotlight');
        };
      }
    );

    // Anton changes the headline's size once it loads, so re-measure then.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());

    return () => {
      ScrollTrigger.removeEventListener('refreshInit', sizeDot);
      mm.revert();
      dot.style.width = '';
      dot.style.height = '';
      dot.style.margin = '';
    };
  }, []);

  return (
    <>
      <div className='portal-dot' ref={dotRef} aria-hidden='true' />
      <div className='circle-text' aria-hidden='true'>
        <p className='circle-text-title' ref={titleRef}>Design Portfolio</p>
      </div>
      {createPortal(
        <p className='circle-text-name' ref={nameRef} aria-hidden='true'>
          <span>Aaman</span>
          <span>Butt</span>
        </p>,
        document.body
      )}
    </>
  );
}

export default CircleExpansion;

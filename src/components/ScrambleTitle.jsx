import { useLayoutEffect, useRef } from 'react';
import '../css/scramble-text.css';

const POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const randomLetter = () => POOL[Math.floor(Math.random() * POOL.length)];
const isLetter = (char) => /[a-z]/i.test(char);

// How long the first letter scrambles, how much later each next letter settles, and the random
// extra per letter. Together they make the letters lock in from left to right.
const BASE_MS = 350;
const STEP_MS = 90;
const JITTER_MS = 220;
const SWAP_EVERY_MS = 55;
// Share of the portal section that must be on screen before the scramble plays.
const PLAY_AT = 0.6;

// One portal heading. Every letter starts as a random letter and settles into the real one,
// left to right. It plays each time the portal section scrolls into view: when the section
// leaves the screen the letters are reset, so scrolling back up and down plays it again.
// The text is always the real heading for screen readers and for visitors who prefer reduced motion.
function ScrambleTitle({ lines }) {
  const rootRef = useRef(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    const items = Array.from(root.querySelectorAll('.scramble-glyph')).map((el) => ({
      el,
      final: el.dataset.final,
      index: Number(el.dataset.index),
      resolveAt: 0,
      done: false,
    }));

    let frame = 0;
    let playing = false;

    // Put every letter back to a random one, ready for the next play.
    const reset = () => {
      cancelAnimationFrame(frame);
      playing = false;
      items.forEach((item) => {
        item.done = false;
        item.el.textContent = randomLetter();
      });
    };

    const play = () => {
      if (playing) return;
      playing = true;
      items.forEach((item) => {
        item.done = false;
        item.resolveAt = BASE_MS + item.index * STEP_MS + Math.random() * JITTER_MS;
        item.el.textContent = randomLetter();
      });

      let startTime = 0;
      let lastSwap = 0;
      const tick = (now) => {
        if (!startTime) { startTime = now; lastSwap = now; }
        const elapsed = now - startTime;
        const swap = now - lastSwap >= SWAP_EVERY_MS;
        if (swap) lastSwap = now;

        let remaining = 0;
        items.forEach((item) => {
          if (item.done) return;
          if (elapsed >= item.resolveAt) {
            item.el.textContent = item.final;
            item.done = true;
          } else {
            remaining += 1;
            if (swap) item.el.textContent = randomLetter();
          }
        });
        if (remaining > 0) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };

    // Start scrambled so nothing readable flashes before the first play.
    reset();

    const section = root.closest('.portal-section');
    let observer;
    if (section && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) {
            // Fully off screen: reset so the next visit plays again.
            reset();
          } else if (entry.intersectionRatio >= PLAY_AT) {
            play();
          }
        });
      }, { threshold: [0, PLAY_AT] });
      observer.observe(section);
    } else {
      play();
    }

    return () => {
      cancelAnimationFrame(frame);
      if (observer) observer.disconnect();
      items.forEach((item) => { item.el.textContent = item.final; });
    };
  }, []);

  return (
    <h2 className='portal-title' aria-label={lines.join(' ')} ref={rootRef}>
      {lines.map((line) => (
        <span key={line} aria-hidden='true'>
          {Array.from(line).map((char, index) => (
            isLetter(char) ? (
              <span className='scramble-letter' data-letter={char} key={index}>
                <span className='scramble-glyph' data-final={char} data-index={index}>{char}</span>
              </span>
            ) : char
          ))}
        </span>
      ))}
    </h2>
  );
}

export default ScrambleTitle;

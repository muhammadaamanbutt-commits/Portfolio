import { useState, useEffect, useRef } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

// How much of the portal's pinned scroll (0 = circle starts growing, 1 = end of the portal)
// the spotlight takes to shrink to nothing. Raise it for a slower contraction, lower it for a
// quicker one.
const FADE_END = 0.2;
// Full size of the glow, in px (matches the original design).
const FULL_RADIUS = 500;

const MouseSpotlight = () => {
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const ref = useRef(null);

    useEffect(() => {
        const handleMouseMove = (e) => {
            setPosition({ x: e.clientX, y: e.clientY });
        };

        window.addEventListener('mousemove', handleMouseMove);
        return () => window.removeEventListener('mousemove', handleMouseMove);
    }, []);

    // While the portal circle expands, the glow contracts toward the cursor and fades out.
    // Scrolling back up reverses it. Driven by the portal's scroll progress, so it is smooth
    // and always in step with the circle.
    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        let frame = 0;

        const update = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                const portal = document.querySelector('.portal-section');
                const st = portal
                    ? ScrollTrigger.getAll().find((t) => t.trigger === portal && t.pin)
                    : null;
                // t: 0 = full glow, 1 = gone
                let t = 0;
                if (st) {
                    t = Math.min(1, Math.max(0, st.progress / FADE_END));
                } else if (portal) {
                    t = portal.getBoundingClientRect().top <= 1 ? 1 : 0;
                }
                // ease so the shrink starts gently and finishes quickly
                const eased = t * t * (3 - 2 * t);
                const radius = Math.max(1, FULL_RADIUS * (1 - eased));
                el.style.setProperty('--spot-r', radius + 'px');
                el.style.opacity = String(1 - eased);
                el.style.visibility = t >= 1 ? 'hidden' : 'visible';
            });
        };

        update();
        window.addEventListener('scroll', update, { passive: true });
        window.addEventListener('resize', update, { passive: true });
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('scroll', update);
            window.removeEventListener('resize', update);
        };
    }, []);

    return <div className="spotlight"
        ref={ref}
        style={{
            '--x': `${position.x}px`,
            '--y': `${position.y}px`,
        }}
    />;
};

export default MouseSpotlight;

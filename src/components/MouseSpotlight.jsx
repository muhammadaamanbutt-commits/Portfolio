import { useEffect, useRef } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

// How much of the portal's pinned scroll (0 = circle starts growing, 1 = end of the portal)
// the spotlight takes to shrink to nothing. Raise it for a slower contraction, lower it for a
// quicker one.
const FADE_END = 0.2;
// Full size of the glow, in px (matches the original design).
const FULL_RADIUS = 500;

const INITIAL_STYLE = {
    '--x': '0px',
    '--y': '0px',
};

const MouseSpotlight = () => {
    const ref = useRef(null);

    // One requestAnimationFrame loop drives both the cursor position and the scroll-driven
    // contraction. While the portal circle expands, the glow contracts toward the cursor and
    // fades out. Scrolling back up reverses it. Driven by the portal's scroll progress, so it
    // is smooth and always in step with the circle.
    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;

        let frame = 0;
        let mouseX = 0;
        let mouseY = 0;
        let portal = null;

        let lastX = null;
        let lastY = null;
        let lastRadius = null;
        let lastOpacity = null;
        let lastVisibility = null;

        const render = () => {
            frame = 0;

            if (mouseX !== lastX) {
                el.style.setProperty('--x', mouseX + 'px');
                lastX = mouseX;
            }
            if (mouseY !== lastY) {
                el.style.setProperty('--y', mouseY + 'px');
                lastY = mouseY;
            }

            if (!portal || !portal.isConnected) {
                portal = document.querySelector('.portal-section');
            }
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
            const opacity = String(1 - eased);
            const visibility = t >= 1 ? 'hidden' : 'visible';

            if (radius !== lastRadius) {
                el.style.setProperty('--spot-r', radius + 'px');
                lastRadius = radius;
            }
            if (opacity !== lastOpacity) {
                el.style.opacity = opacity;
                lastOpacity = opacity;
            }
            if (visibility !== lastVisibility) {
                el.style.visibility = visibility;
                lastVisibility = visibility;
            }
        };

        const schedule = () => {
            if (!frame) frame = requestAnimationFrame(render);
        };

        const handleMouseMove = (e) => {
            mouseX = e.clientX;
            mouseY = e.clientY;
            schedule();
        };

        schedule();
        window.addEventListener('mousemove', handleMouseMove, { passive: true });
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule, { passive: true });
        return () => {
            if (frame) cancelAnimationFrame(frame);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', schedule);
        };
    }, []);

    return <div className="spotlight" ref={ref} style={INITIAL_STYLE} />;
};

export default MouseSpotlight;

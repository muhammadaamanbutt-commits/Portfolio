import { useRef } from 'react';
import '../css/style.css';

// A tap must stay within this many pixels of where the finger landed.
const TAP_SLOP_PX = 10;
// A touch that lands this soon after the page last scrolled is treated as "stopping the scroll", not a tap.
const SCROLL_SETTLE_MS = 150;

let lastScrollAt = 0;
if (typeof window !== 'undefined') {
    window.addEventListener('scroll', () => { lastScrollAt = Date.now(); }, { passive: true });
}

const ProjectCard = ({ title, description, projectimage, link }) => {
    const touch = useRef({ x: 0, y: 0, scrollY: 0, ignore: false });

    const handleTouchStart = (e) => {
        const t = e.touches[0];
        touch.current = {
            x: t.clientX,
            y: t.clientY,
            scrollY: window.scrollY,
            // Finger came down while the page was still scrolling (momentum): not a deliberate tap.
            ignore: Date.now() - lastScrollAt < SCROLL_SETTLE_MS,
        };
    };

    const handleTouchMove = (e) => {
        const t = e.touches[0];
        const c = touch.current;
        if (Math.abs(t.clientX - c.x) > TAP_SLOP_PX || Math.abs(t.clientY - c.y) > TAP_SLOP_PX) {
            c.ignore = true;
        }
    };

    const handleClick = (e) => {
        const c = touch.current;
        // Only guard clicks that came from a touch; mouse clicks on desktop are untouched.
        if (c.ignore || Math.abs(window.scrollY - c.scrollY) > 2) {
            e.preventDefault();
        }
        // Reset so a later mouse click is never blocked by stale touch state.
        touch.current = { x: 0, y: 0, scrollY: window.scrollY, ignore: false };
    };

    return (
        <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            className="project-card mb-1"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onClick={handleClick}
        >
            <div data-aos="fade-left" data-aos-duration="500" className="row d-flex flex-column flex-md-row gap-3">
                <div className="col-md-3 col-lg-3 thumbnail-container">
                    <div className="thumbnail"><img src={projectimage} alt={title} loading="lazy" decoding="async" className="thumbnail" /></div>
                </div>
                <div className="col-md-9 col-lg-9 w-100">
                    <h3 className="project-title">
                        {title}
                        <svg className="arrow" viewBox="0 0 24 24">
                            <line x1="7" y1="17" x2="17" y2="7"></line>
                            <polyline points="7 7 17 7 17 17"></polyline>
                        </svg>
                    </h3>
                    <p className="project-description">{description}</p>
                </div>
            </div>
        </a>
    );
};

export default ProjectCard;

import { useEffect } from 'react';
import '../css/style.css';


const BackgroundEffects = () => {
    useEffect(() => {
        const isMobile = window.matchMedia('(max-width: 1024)').matches;

        if (isMobile) return;

        const card = document.getElementById('myCard');
        const card2 = document.getElementById('myCard2');

        let frameId = 0;
        let clientX = 0;
        let clientY = 0;

        const applyTransforms = () => {
            frameId = 0;
            const x = (window.innerWidth / 2 - clientX) / 10;
            const y = (window.innerHeight / 2 - clientY) / 10;

            if (card) {
                card.style.transform = `
        translate(${x}px, ${y}px)
        rotateX(${-y * 0.05}deg)
        rotateY(${x * 0.05}deg)
      `;
            }

            if (card2) {
                card2.style.transform = `
        translate(${-x * 0.8}px, ${-y * 0.8}px)
        rotateX(${y * 0.1}deg)
        rotateY(${-x * 0.1}deg)
      `;
            }
        };

        const handleMouseMove = (e) => {
            clientX = e.clientX;
            clientY = e.clientY;
            if (!frameId) frameId = window.requestAnimationFrame(applyTransforms);
        };

        window.addEventListener('mousemove', handleMouseMove, { passive: true });
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            if (frameId) window.cancelAnimationFrame(frameId);
        };
    }, []);

    return (
        <>
            <div data-aos="fade-left" data-aos-duration="1500" id="bgcircle"><div id="myCard"></div></div>
            <div data-aos="fade-left" data-aos-duration="1500" id="bgcircle2"><div id="myCard2"></div></div>
        </>
    );
};

export default BackgroundEffects;

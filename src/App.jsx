import { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import MainContent from './components/MainContent';
import PortalSection from './components/PortalSection';
import GraphicPortfolioSection from './components/GraphicPortfolioSection';
import BackgroundEffects from './components/BackgroundEffects';
import MouseSpotlight from './components/MouseSpotlight';
import './css/style.css';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'aos/dist/aos.css';
import './css/portal-transition.css';
import AOS from 'aos';



const App = () => {
  const [activeSection, setActiveSection] = useState('about');
  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'dark';
    const storedTheme = window.localStorage.getItem('theme');
    if (storedTheme === 'dark' || storedTheme === 'light') return storedTheme;
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    return prefersDark ? 'dark' : 'light';
  });

  useEffect(() => {
    AOS.init({ once: false, mirror: true, offset: 50 });

    // The page height changes after startup (lazy images, hallway scene, fonts), which leaves
    // AOS with stale trigger positions. Re-measure whenever that happens.
    let refreshTimer = 0;
    const scheduleRefresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => AOS.refreshHard(), 150);
    };
    window.addEventListener('load', scheduleRefresh);
    document.addEventListener('load', scheduleRefresh, true); // image loads (capture, load doesn't bubble)
    document.fonts?.ready.then(scheduleRefresh);
    let resizeObserver;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(scheduleRefresh);
      resizeObserver.observe(document.body);
    }
    scheduleRefresh();

    const handleScroll = () => {
      const sections = ['about', 'resume', 'projectsection', 'graphicdesign'];
      let current = "";

      sections.forEach((id) => {
        const section = document.getElementById(id);
        if (section) {
          const sectionTop = section.getBoundingClientRect().top + window.pageYOffset;
          if (window.pageYOffset >= sectionTop - 200) {
            current = id;
          }
        }
      });
      setActiveSection(current || 'about');
    };

    window.addEventListener('scroll', handleScroll);

    // Scroll to top after a short delay
    setTimeout(() => {
      window.scrollTo(0, 0);
    }, 100);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('load', scheduleRefresh);
      document.removeEventListener('load', scheduleRefresh, true);
      clearTimeout(refreshTimer);
      resizeObserver?.disconnect();
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem('theme', theme);
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prevTheme) => (prevTheme === 'dark' ? 'light' : 'dark'));
  };

  return (
    <>
      <div className="original-root">
        <MouseSpotlight />
        <main className="container-fluid pt-0 pb-4">
          <div className="intro">
            <Sidebar
              activeSection={activeSection}
              theme={theme}
              onToggleTheme={handleToggleTheme}
            />
            <MainContent />
          </div>
          <BackgroundEffects />
        </main>
      </div>
      <PortalSection />
      <GraphicPortfolioSection />
    </>
  );
};

export default App;

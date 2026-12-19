// Back to Top returns to the profile picture at the very top of the page (the old #main anchor
// stopped at the about section, below it).
const backToTop = (e) => {
  e.preventDefault()
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
  const profileLink = document.querySelector('#profile-pic a')
  if (profileLink) profileLink.focus({ preventScroll: true })
}

export default function GraphicFooter() { 
  return (
    <footer className="site-footer" id="contact" aria-labelledby="contact-title" tabIndex="-1">
      <div className="container">
        <h2 className="footer-heading" id="contact-title">Got a brand that needs a voice?</h2>
        <a href="mailto:muhammadaamanbutt@gmail.com" className="footer-email">muhammadaamanbutt@gmail.com</a>
        <div className="footer-meta">
          <span>© {new Date().getFullYear()} Aaman Butt</span>
          <span>Based remote — worldwide</span>
        </div>
        <div className="footer-credits">
          <p className="footer-credit-text">
            Designed and developed by <strong>M. Aaman Butt</strong>.
          </p>
          <p className="footer-credit-text">
            Built with React, JavaScript, and Bootstrap CSS. Deployed on Vercel.
          </p>
          <p className="footer-credit-text">
            © {new Date().getFullYear()} All Rights Reserved.
          </p>
          <a href="#profile-pic" className="footer-top-link" onClick={backToTop}>Back to Top ↑</a>
        </div>
      </div>
    </footer>
  )
}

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
          <a href="#main" className="footer-top-link">Back to Top ↑</a>
        </div>
      </div>
    </footer>
  )
}

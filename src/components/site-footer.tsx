import { BrandMark } from "@/components/brand";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="page-container">
        <div className="site-footer__main">
          <a aria-label="SpeakMate home" className="brand-link" href="#top">
            <BrandMark />
          </a>
          <p className="site-footer__mission">
            Helping you speak for yourself, in the moments that matter.
          </p>
          <a className="site-footer__back" href="#top">Back to top <span aria-hidden="true">↑</span></a>
        </div>
        <div className="site-footer__privacy">
          <span className="privacy-icon" aria-hidden="true">✳</span>
          <p>
            <strong>Your voice stays yours.</strong> This preview does not request
            microphone access or save personal data. Voice practice will only be
            available with clear browser permission.
          </p>
        </div>
        <div className="site-footer__bottom">
          <span>© SpeakMate 2026</span>
          <span>Designed for learning, built around your words.</span>
        </div>
      </div>
    </footer>
  );
}

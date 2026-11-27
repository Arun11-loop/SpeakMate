import Link from "next/link";
import { BrandMark } from "@/components/brand";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="page-container">
        <div className="site-footer__main">
          <Link aria-label="SpeakMate home" className="brand-link" href="/">
            <BrandMark />
          </Link>
          <p className="site-footer__mission">
            Helping you speak for yourself, in the moments that matter.
          </p>
          <Link className="site-footer__back" href="/#top">Back to top <span aria-hidden="true">↑</span></Link>
        </div>
        <div className="site-footer__privacy">
          <span className="privacy-icon" aria-hidden="true">✳</span>
          <p>
            <strong>Your voice stays yours.</strong> Microphone permission is requested only when you choose Start.
            Browser speech recognition may use an external service. SpeakMate does not save audio; session transcripts
            stay in the page and clear when you leave.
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

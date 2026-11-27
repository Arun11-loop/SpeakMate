import { BrandMark } from "@/components/brand";
import { Icon } from "@/components/icon";

const navItems = [
  { href: "#scenarios", label: "Practice" },
  { href: "#growth-loop", label: "Growth Loop" },
  { href: "#approach", label: "Our approach" },
];

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="site-header__inner page-container">
        <a aria-label="SpeakMate home" className="brand-link" href="#top">
          <BrandMark />
        </a>

        <nav aria-label="Main navigation" className="main-nav">
          {navItems.map((item) => (
            <a href={item.href} key={item.href}>
              {item.label}
            </a>
          ))}
        </nav>

        <a className="button button--small button--outline" href="#scenarios">
          Start speaking
          <Icon className="icon icon--small" name="arrow-up-right" />
        </a>
      </div>
    </header>
  );
}

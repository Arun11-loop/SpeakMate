import Link from "next/link";
import { BrandMark } from "@/components/brand";
import { Icon } from "@/components/icon";

const navItems = [
  { href: "/#scenarios", label: "Practice" },
  { href: "/#growth-loop", label: "Growth Loop" },
  { href: "/profile", label: "My profile" },
  { href: "/#approach", label: "Our approach" },
];

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="site-header__inner page-container">
        <Link aria-label="SpeakMate home" className="brand-link" href="/">
          <BrandMark />
        </Link>

        <nav aria-label="Main navigation" className="main-nav">
          {navItems.map((item) => (
            <Link href={item.href} key={item.href}>
              {item.label}
            </Link>
          ))}
        </nav>

        <Link className="button button--small button--outline" href="/practice">
          Start speaking
          <Icon className="icon icon--small" name="arrow-up-right" />
        </Link>
      </div>
    </header>
  );
}

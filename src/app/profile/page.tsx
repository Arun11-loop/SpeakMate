import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ProfilePanel } from "@/features/profile/profile-panel";

export const metadata: Metadata = { title: "My communication profile | SpeakMate" };
export default function ProfilePage() {
  return <><SiteHeader /><main id="main-content" className="practice-page"><div className="page-container"><div className="practice-page__intro"><p className="eyebrow">Your learning journey</p><h1>My communication profile</h1><p>Reflect on your practice and decide how much support to use next.</p></div><ProfilePanel /></div></main><SiteFooter /></>;
}

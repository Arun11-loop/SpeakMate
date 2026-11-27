import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "SpeakMate — Your knowledge deserves a voice",
  description:
    "A voice-first communication practice platform for Indian students and young professionals. From knowledge to expression, from assistance to independence.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html data-scroll-behavior="smooth" lang="en-IN">
      <body>{children}</body>
    </html>
  );
}

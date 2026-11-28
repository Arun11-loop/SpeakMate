"use client";
import { useState } from "react";
import Link from "next/link";
import type { ProgressEntry } from "./profile-model";
import { saveProgress } from "./profile-storage";

export function SaveProgress({ entry }: { entry: ProgressEntry }) {
  const [message, setMessage] = useState("");
  return <aside className="practice-support" aria-label="Save local progress">
    <strong>Save to your communication profile?</strong>
    <p>Optional: save this {entry.loop ? "Growth Loop and session" : "session"} summary on this browser. Only settings, counts, available measurements{entry.loop ? ", hint requests, technique category and self-reflections" : ""} are saved. No audio, transcripts, quotes or credentials. Anyone using this browser profile may see it; you can clear it anytime.</p>
    <div className="growth-actions"><button type="button" className="button button--outline" onClick={() => {
      try { saveProgress(entry); setMessage("Summary saved on this browser."); }
      catch { setMessage("Could not save progress. Browser storage may be blocked or full."); }
    }}>{entry.loop ? "Save Growth Loop summary" : "Save session summary"}</button><Link href="/profile">View my profile</Link></div>
    <p role="status">{message}</p>
  </aside>;
}

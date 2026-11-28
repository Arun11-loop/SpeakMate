"use client";
import { useState } from "react";
import Link from "next/link";
import { getScenario } from "../practice/scenarios";
import { recommendDifficulty } from "../coaching/adaptive-coaching";
import { MAX_HISTORY, profilePracticeHref, type Metrics } from "./profile-model";
import { clearProgress, useProgress } from "./profile-storage";

function metric(value: number | null) { return value === null ? "Unavailable" : Number(value.toFixed(1)).toString(); }
function Measurements({ metrics }: { metrics: Metrics }) {
  return <dl className="profile-measurements"><div><dt>Completed recognized words</dt><dd>{metric(metrics.words)}</dd></div><div><dt>Estimated pace (WPM)</dt><dd>{metric(metrics.pace)}</dd></div><div><dt>Definite fillers / 100 words</dt><dd>{metric(metrics.fillerRate)}</dd></div></dl>;
}
export function ProfilePanel() {
  const entries = useProgress();
  const [message, setMessage] = useState("");
  const latest = entries[0];
  const recommendation = latest ? recommendDifficulty(latest.configuration.difficulty, latest.loop) : null;
  return <section className="profile-panel" aria-label="Saved communication progress">
    <p className="growth-note">Local summaries only, saved when you explicitly choose Save. Up to {MAX_HISTORY} recent sessions on this browser and origin; no account or cross-device sync.</p>
    <div className="growth-samples"><article className="feedback-growth-card"><h3>Saved sessions</h3><strong>{entries.length}</strong></article><article className="feedback-growth-card"><h3>Saved completed Growth Loops</h3><strong>{entries.filter((entry) => entry.loop).length}</strong></article></div>
    {latest && recommendation ? <article className="feedback-growth-card"><p className="eyebrow">Suggested next session</p><h3 className="profile-level">{recommendation.difficulty} support</h3><p>{recommendation.reason}</p><p className="growth-note">A suggestion based on your latest saved session, not a skill score. You can change the settings.</p><Link className="button button--primary" href={profilePracticeHref({ ...latest.configuration, difficulty: recommendation.difficulty })}>Use suggested settings</Link></article> : <article className="feedback-growth-card"><h3>Start building your profile</h3><p>Complete practice, then choose Save session summary or Save Growth Loop summary. Nothing is saved automatically.</p><Link className="button button--primary" href="/practice">Start practice</Link></article>}
    <h2>Practice history</h2>
    <p className="growth-note">Different scenarios, engines and conditions are not directly comparable. Review session measurements individually and same-question browser comparisons below. These are not communication scores.</p>
    {entries.map((entry) => <article key={entry.id} className="feedback-growth-card"><h3>{getScenario(entry.configuration.scenarioId)?.title}</h3><p className="growth-note">{new Date(entry.savedAt).toLocaleDateString()} · {entry.mode === "browser" ? "Browser Practice" : "Gemini Live"} · {entry.configuration.difficulty} · {entry.completedResponses} completed responses</p><Measurements metrics={entry.metrics} />
      {entry.loop && <><h4>Growth Loop · {entry.loop.technique}</h4><p>Rescue hints requested: {entry.loop.retryHints} in retry, {entry.loop.transferHints} in transfer (including restarted attempts within this loop).</p><p>Self-review: retry — {entry.loop.retryReflection ?? "Not provided"}; transfer — {entry.loop.transferReflection ?? "Not provided"}.</p><p className="growth-note">{entry.loop.spokenRetry && entry.loop.spokenTransfer ? "Both drills used browser speech." : "At least one drill used typed practice."} Hint counts cover only in-app rescue requests, not outside assistance.</p>{entry.loop.start && entry.loop.retry && <div className="growth-samples"><div><strong>Same-question start</strong><Measurements metrics={entry.loop.start} /></div><div><strong>Same-question retry</strong><Measurements metrics={entry.loop.retry} /></div></div>}</>}
    </article>)}
    <div className="growth-actions"><button className="button button--outline" type="button" onClick={() => { if (!window.confirm("Clear all SpeakMate saved summaries on this browser?")) return; try { clearProgress(); setMessage("Saved summaries cleared."); } catch { setMessage("Could not clear browser storage."); } }}>Clear all saved progress</button><Link href="/practice">Back to practice</Link></div><p role="status">{message}</p>
  </section>;
}

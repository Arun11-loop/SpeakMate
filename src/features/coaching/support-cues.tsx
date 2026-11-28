"use client";

import { useState } from "react";
import type { Difficulty, ScenarioId } from "../practice/scenarios";
import { initialCues, rescueCue } from "./adaptive-coaching";

export function SupportCues({ scenario, difficulty, onHint }: { scenario: ScenarioId; difficulty: Difficulty; onHint?: () => void }) {
  const [revealed, setRevealed] = useState(false);
  const cues = initialCues(scenario, difficulty);
  return <aside className="practice-support" aria-label="Optional communication support">
    {cues.length > 0 && <><strong>{difficulty === "guided" ? "Answer framework" : "A light starting cue"}</strong><ul>{cues.map((cue) => <li key={cue}>{cue}</li>)}</ul></>}
    {!revealed ? <button type="button" className="button button--outline" onClick={() => { setRevealed(true); onHint?.(); }}>I&apos;m stuck — show a hint</button> : <div role="status"><strong>Rescue hint</strong><p>{rescueCue(scenario)}</p><small>Use your own experience. No model answer is supplied.</small></div>}
  </aside>;
}

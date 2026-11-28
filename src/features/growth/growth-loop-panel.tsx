"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { reflectionOptions, recommendDifficulty, type Reflection } from "../coaching/adaptive-coaching";
import { SupportCues } from "../coaching/support-cues";
import { createLoopSummary, profilePracticeHref, type ProgressEntry } from "../profile/profile-model";
import { SaveProgress } from "../profile/save-progress";
import type { PracticeScenario } from "../practice/scenarios";
import { useVoicePractice } from "../practice/use-voice-practice";
import { captureGrowthSample, compareGrowthSamples, createGrowthPlan, type GrowthPlan, type GrowthSample } from "./growth-loop";

type Stage = "baseline" | "retry" | "compare" | "transfer" | "complete";
const stages = ["Speak", "Analyze", "Coach", "Retry", "Compare", "Transfer"];

function FocusedAttempt({ scenario, prompt, onAccept, onRestart, onHint }: {
  scenario: PracticeScenario;
  prompt: string;
  onAccept: (sample: GrowthSample) => void;
  onRestart: () => void;
  onHint?: () => void;
}) {
  const practice = useVoicePractice(scenario, prompt);
  const state = practice.sessionState;
  const sample = practice.transcripts.map((entry) => captureGrowthSample(entry, prompt)).find((entry) => entry !== null) ?? null;
  const ready = practice.capabilitiesChecked && practice.capabilities.recognition && practice.capabilities.microphonePermission;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    practice.submitTypedResponse();
  }
  return <div className="growth-drill">
    <p className="growth-drill__question">{prompt}</p>
    <p className="growth-note">One fixed prompt, no generated answer or follow-up conversation. Browser speech is set to en-IN; recognition may use your browser provider. Typed practice is separate from speech measurement.</p>
    {onHint && state !== "completed" && <SupportCues scenario={scenario.id} difficulty="independent" onHint={onHint} />}
    <p role="status" aria-live="polite" className="growth-status">{state === "listening" ? "Listening — speak in your own words." : state === "speaking" ? "Playing the question." : state === "processing" ? "Finalizing your response." : state === "closing" ? "Finishing the response…" : state === "completed" ? "Response finished. Review it before continuing." : state === "requesting-permission" ? "Waiting for microphone permission." : state === "paused" ? "Paused." : state === "typing" ? "Typed practice — no microphone." : state === "error" ? "Voice practice needs attention." : "Ready for your response."}</p>
    {practice.errorMessage && <p role="alert" className="voice-error">{practice.errorMessage}</p>}
    {practice.notice && <p className="growth-note" role="status">{practice.notice}</p>}
    {(state === "idle" || state === "error") && <div className="growth-actions">
      <button type="button" className="button button--primary" disabled={!ready} onClick={practice.startVoicePractice}>{!practice.capabilitiesChecked ? "Checking browser support…" : ready ? "Start voice response" : "Voice unavailable"}</button>
      <button type="button" className="button button--outline" onClick={practice.startTypedPractice}>Use typed response</button>
    </div>}
    {state === "typing" && <form className="growth-drill" onSubmit={submit}>
      <label htmlFor="growth-typed">Your own response</label>
      <textarea id="growth-typed" rows={4} value={practice.draft} onChange={(event) => practice.setDraft(event.currentTarget.value)} />
      <button type="submit" className="button button--primary" disabled={!practice.draft.trim()}>Finish typed response</button>
    </form>}
    {practice.mode === "voice" && (practice.finalTranscript || practice.interimTranscript) && <p className="growth-transcript" aria-live="polite">{practice.finalTranscript} {practice.interimTranscript}</p>}
    {!["idle", "completed", "closing", "requesting-permission"].includes(state) && <div className="growth-actions">
      {practice.mode === "voice" && ["listening", "paused", "error"].includes(state) && <button type="button" className="button button--primary" disabled={state !== "listening" && !practice.canCompleteVoiceResponse} onClick={practice.doneSpeaking}>Done Speaking</button>}
      {state === "listening" && <button type="button" className="button button--outline" onClick={practice.pauseSession}>Pause</button>}
      {state === "paused" && <button type="button" className="button button--outline" onClick={practice.resumeSession}>Resume</button>}
      {["listening", "paused", "speaking", "typing"].includes(state) && <button type="button" className="button button--outline" onClick={practice.repeatCurrentPrompt}>Repeat question</button>}
      {practice.mode !== null && <button type="button" className="button button--text" onClick={practice.finishPractice}>Finish early</button>}
    </div>}
    {state === "completed" && <>
      {sample ? <>
        {sample.originalText !== null && <p className="growth-note">Original recognition: {sample.originalText}</p>}
        <label htmlFor="growth-reviewed">Review or correct your response</label>
        <textarea id="growth-reviewed" rows={4} value={sample.text} onChange={(event) => practice.editTranscript(sample.id, event.currentTarget.value)} />
        <p className="growth-note">Edits are for reflection only and do not change speech measurements.</p>
        <button type="button" className="button button--primary" onClick={() => onAccept(sample)}>Use this completed response</button>
      </> : <p role="status">No usable completed response. Try the question again; unfinished or empty speech is not used for comparison.</p>}
      <button type="button" className="button button--outline" onClick={onRestart}>Try this question again</button>
    </>}
  </div>;
}

function valueLabel(value: number | null, unit = ""): string {
  return value === null ? "Unavailable" : `${Number(value.toFixed(1))}${unit}`;
}

function deltaLabel(value: number | null, unit: string): string {
  if (value === null) return "Unavailable";
  const rounded = Number(value.toFixed(1));
  return `${rounded > 0 ? "+" : ""}${rounded}${unit}`;
}

function SampleCard({ label, sample }: { label: string; sample: GrowthSample }) {
  return <article className="feedback-growth-card">
    <h4>{label}</h4>
    <p className="growth-note">{sample.source === "typed" ? "Typed response" : "Browser-recognized speech"}</p>
    <p className="growth-transcript">{sample.text || "No reviewed text"}</p>
    {sample.originalText !== null && sample.originalText !== sample.text && <p className="growth-note">Original recognition: {sample.originalText}</p>}
  </article>;
}

function ReflectionChoice({ name, value, onChange }: { name: string; value: Reflection | null; onChange: (value: Reflection) => void }) {
  return <fieldset className="growth-reflection">
    <legend>Self-review: did you apply your chosen technique?</legend>
    {reflectionOptions.map((option) => <label key={option}><input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} /> {option}</label>)}
    <p className="growth-note">Your own reflection, not an automated skill rating.</p>
  </fieldset>;
}

function GrowthRun({ scenario, plan, progress, onExit }: { scenario: PracticeScenario; plan: GrowthPlan; progress: ProgressEntry; onExit: () => void }) {
  const [stage, setStage] = useState<Stage>(plan.baseline ? "retry" : "baseline");
  const [baseline, setBaseline] = useState<GrowthSample | null>(plan.baseline);
  const [retry, setRetry] = useState<GrowthSample | null>(null);
  const [transfer, setTransfer] = useState<GrowthSample | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [retryReflection, setRetryReflection] = useState<Reflection | null>(null);
  const [transferReflection, setTransferReflection] = useState<Reflection | null>(null);
  const [retryHints, setRetryHints] = useState(0);
  const [transferHints, setTransferHints] = useState(0);
  const evidence = { spokenRetry: retry?.source === "browser-speech", spokenTransfer: transfer?.source === "browser-speech", retryHints, transferHints, retryReflection, transferReflection };
  const recommendation = recommendDifficulty(progress.configuration.difficulty, evidence);
  const comparison = baseline && retry ? compareGrowthSamples(baseline, retry) : null;
  const stageLabel = { baseline: "Collect a comparable starting response", retry: retryHints ? "Retry practice · rescue hint requested" : "Retry without rescue hints", compare: "Compare your responses", transfer: "Transfer to a new question", complete: "Growth Loop complete" }[stage];
  const stageIndex = stage === "baseline" ? 0 : stage === "retry" ? 3 : stage === "compare" ? 4 : 5;
  function accept(sample: GrowthSample) {
    if (stage === "baseline") { setBaseline(sample); setStage("retry"); }
    else if (stage === "retry") { setRetry(sample); setRetryReflection(null); setStage("compare"); }
    else if (stage === "transfer") { setTransfer(sample); setTransferReflection(null); setStage("complete"); }
  }
  function redoRetry() {
    setRetry(null);
    setRetryReflection(null);
    setTransfer(null);
    setTransferReflection(null);
    setEpoch((value) => value + 1);
    setStage("retry");
  }
  return <section className="growth-loop-panel" aria-label="SpeakMate Growth Loop">
    <p className="eyebrow">SpeakMate Growth Loop</p>
    <ol className="growth-stage-list" aria-label="Growth Loop stages">
      {stages.map((label, index) => <li key={label} aria-current={stage !== "complete" && index === stageIndex ? "step" : undefined} className={stage === "complete" || index < stageIndex ? "growth-stage--done" : ""}>{index + 1}. {label}</li>)}
    </ol>
    <h3 aria-live="polite">{stageLabel}</h3>
    <p className="growth-note">Goal selected from {plan.guidanceSource} coaching. {plan.baseline ? "Your completed response to the first scripted question is the reference." : "The starting response is a calibration after coaching, not a pre-coaching score."}</p>
    {stage === "baseline" || stage === "retry" || stage === "transfer" ? <>
      <details className="growth-goal"><summary>Review your chosen goal before speaking</summary><p><strong>{plan.goal.goal}</strong></p><p>{plan.goal.successCriteria}</p><p><strong>{plan.technique.name}</strong> — {plan.technique.description}</p></details>
      {stage === "retry" && <p className="growth-note">Answer the same question again. Try without referring to earlier coaching. If stuck, request a small hint; that use will be recorded, not penalized.</p>}
      {stage === "transfer" && <p className="growth-note">Use the same technique in a new situation. This is not a comparable repeat of the original question.</p>}
      <FocusedAttempt key={`${stage}:${epoch}`} scenario={scenario} prompt={stage === "transfer" ? plan.transferPrompt : plan.prompt} onAccept={accept} onHint={stage === "retry" ? () => setRetryHints((n) => n + 1) : stage === "transfer" ? () => setTransferHints((n) => n + 1) : undefined} onRestart={() => setEpoch((value) => value + 1)} />
    </> : null}
    {(stage === "compare" || stage === "complete") && baseline && retry && comparison && <>
      <p><strong>Your goal:</strong> {plan.goal.goal}</p>
      <p className="growth-note">{plan.goal.successCriteria}</p>
      <p className="growth-note">{comparison.reason}</p>
      <p className="growth-note">Same question: {plan.prompt}</p>
      <div className="growth-samples"><SampleCard label="Starting response" sample={baseline} /><SampleCard label={retryHints ? "Retry · rescue hint requested" : "Retry · no rescue hint requested"} sample={retry} /></div>
      {comparison.comparable && <div className="growth-table-wrap"><table className="growth-table">
        <caption>Observed differences — not improvement scores</caption>
        <thead><tr><th scope="col">Measurement</th><th scope="col">Start</th><th scope="col">Retry</th><th scope="col">Change</th></tr></thead>
        <tbody>{comparison.rows.map((row) => <tr key={row.label}><th scope="row">{row.label}</th><td>{valueLabel(row.baseline, row.unit)}</td><td>{valueLabel(row.retry, row.unit)}</td><td>{deltaLabel(row.delta, row.unit)}</td></tr>)}</tbody>
      </table></div>}
      <p className="growth-note">Filler rates require at least 15 recognized words in each displayed sample; pace requires enough measured listening. More words, fewer detected fillers or faster speech do not automatically mean clearer communication. Keep language, microphone and surroundings similar.</p>
      <p className="growth-note">Rescue hints requested in retry practice: {retryHints} (including restarts). No hint request does not prove independence; other help may have been used.</p>
      <ReflectionChoice name="growth-retry-reflection" value={retryReflection} onChange={setRetryReflection} />
      {stage === "compare" && <div className="growth-actions"><button type="button" className="button button--primary" onClick={() => setStage("transfer")}>Start transfer challenge</button><button type="button" className="button button--outline" onClick={redoRetry}>Redo retry</button></div>}
    </>}
    {stage === "complete" && transfer && <>
      <h4>New challenge response</h4><p className="growth-note">{plan.transferPrompt}</p>
      <SampleCard label="Transfer attempt" sample={transfer} />
      <ReflectionChoice name="growth-transfer-reflection" value={transferReflection} onChange={setTransferReflection} />
      <p role="status">You completed a retry and a new challenge. This shows practice completion, not verified mastery or lasting improvement.</p>
      {baseline && retry && <><article className="feedback-growth-card"><p className="eyebrow">Suggested next practice</p><h4 className="profile-level">{recommendation.difficulty} support</h4><p>{recommendation.reason}</p><p className="growth-note">Rescue hints: {retryHints} retry, {transferHints} transfer. Only in-app hint requests are measured; reflections are self-reported.</p><Link className="button button--outline" href={profilePracticeHref({ ...progress.configuration, difficulty: recommendation.difficulty })}>Use suggested settings</Link></article><SaveProgress key={`${retryReflection}:${transferReflection}`} entry={{ ...progress, loop: createLoopSummary(evidence, plan.technique.name, baseline, retry) }} /></>}
      <button type="button" className="button button--outline" onClick={redoRetry}>Practice the retry again</button>
    </>}
    <button type="button" className="button button--text" onClick={onExit}>{stage === "complete" ? "Close Growth Loop" : "Cancel Growth Loop"}</button>
    <p className="growth-note">Responses stay in this page’s memory. Only a summary is saved if you explicitly choose Save. Changing the session, editing the original evidence, or leaving clears this loop. No extra Gemini calls are made by these drills.</p>
  </section>;
}

export function GrowthLoopPanel({ ready = true, progress, ...input }: Parameters<typeof createGrowthPlan>[0] & { ready?: boolean; progress: ProgressEntry }) {
  const [plan, setPlan] = useState<GrowthPlan | null>(null);
  if (plan) return <GrowthRun scenario={input.scenario} plan={plan} progress={progress} onExit={() => setPlan(null)} />;
  return <section className="growth-loop-panel" aria-label="Start SpeakMate Growth Loop">
    <p className="eyebrow">Turn feedback into practice</p>
    <h3>Retry, compare and transfer</h3>
    <p>Use your chosen coaching technique on a fixed voice question, compare the responses, then apply it to a new challenge. The same-question drill may differ from the suggested challenge above.</p>
    <p className="growth-note">{input.practiceMode === "gemini-live" ? "Live dialogue cannot be compared directly with browser recognition. This loop collects a separate browser-voice calibration first." : "A completed response to the first scripted question can be reused as the baseline. Otherwise, record a new starting response."}</p>
    <p><strong>Goal to practise:</strong> {input.goal.goal}</p>
    <p className="growth-note">{input.goal.successCriteria}</p>
    <button type="button" className="button button--primary" disabled={!ready} onClick={() => setPlan(createGrowthPlan(input))}>Start Growth Loop</button>
    {!ready && <p role="status" className="growth-note">Wait until the current session or feedback request has finished.</p>}
  </section>;
}

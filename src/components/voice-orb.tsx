import { Icon } from "@/components/icon";
import type { VoiceSessionState } from "@/features/practice/session-machine";

const waveform = [12, 21, 30, 18, 39, 26, 34, 16, 27, 13, 21, 10];

const stateLabels: Record<VoiceSessionState, string> = {
  idle: "Ready · microphone off",
  "requesting-permission": "Waiting for browser permission",
  listening: "Listening · browser speech recognition",
  processing: "Processing browser speech result",
  speaking: "Speaking the scenario prompt",
  closing: "Speaking a short closing message",
  paused: "Paused · microphone off",
  completed: "Complete · voice input stopped",
  error: "Voice issue · choose another path",
  typing: "Typed response · microphone off",
};

export function VoiceOrb({
  sessionState = "idle",
  variant = "hero",
}: {
  sessionState?: VoiceSessionState;
  variant?: "hero" | "studio";
}) {
  const status = variant === "hero" ? "Idle preview · no microphone access" : stateLabels[sessionState];

  return (
    <div
      aria-label={variant === "hero" ? "Decorative illustration of an idle voice orb" : `Voice session state: ${stateLabels[sessionState]}`}
      className={`orb-scene${variant === "studio" ? " orb-scene--studio" : ""}`}
      data-state={sessionState}
      role="img"
    >
      <div aria-hidden="true" className="orb-orbit orb-orbit--outer" />
      <div aria-hidden="true" className="orb-orbit orb-orbit--inner" />
      <span aria-hidden="true" className="orb-spark orb-spark--one" />
      <span aria-hidden="true" className="orb-spark orb-spark--two" />
      <span aria-hidden="true" className="orb-spark orb-spark--three" />

      <div aria-hidden="true" className="voice-orb">
        <div className="voice-orb__core">
          {waveform.map((height, index) => (
            <span
              className="voice-orb__wave"
              key={`${height}-${index}`}
              style={{ height: `${height}px` }}
            />
          ))}
        </div>
      </div>

      <div className="orb-caption">
        <span className="orb-caption__icon"><Icon name="mic" /></span>
        <span>
          <span className="orb-caption__label">{variant === "hero" ? "Your voice, at the centre" : "SpeakMate voice studio"}</span>
          <span className="orb-caption__status"><i /> {status}</span>
        </span>
      </div>

      {variant === "hero" ? <p className="orb-note">A little space to find your words.</p> : null}
    </div>
  );
}

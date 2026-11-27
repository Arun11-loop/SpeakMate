import { Icon } from "@/components/icon";

const waveform = [12, 21, 30, 18, 39, 26, 34, 16, 27, 13, 21, 10];

export function VoiceOrb() {
  return (
    <div className="orb-scene" role="img" aria-label="Decorative illustration of an idle voice orb">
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
          <span className="orb-caption__label">Your voice, at the centre</span>
          <span className="orb-caption__status"><i /> Idle preview · no microphone access</span>
        </span>
      </div>

      <p className="orb-note">A little space to find your words.</p>
    </div>
  );
}

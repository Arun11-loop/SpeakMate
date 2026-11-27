import { Icon, type IconName } from "@/components/icon";

const steps: { label: string; detail: string; icon: IconName }[] = [
  { label: "Speak", detail: "Make an attempt", icon: "mic" },
  { label: "Analyze", detail: "Notice what happened", icon: "compass" },
  { label: "Coach", detail: "Choose one next step", icon: "lightbulb" },
  { label: "Retry", detail: "Try it in your words", icon: "refresh" },
  { label: "Compare", detail: "See what changed", icon: "layers" },
  { label: "Transfer", detail: "Use it somewhere new", icon: "network" },
];

export function GrowthLoop() {
  return (
    <div className="growth-loop">
      <ol className="growth-loop__steps">
        {steps.map((step, index) => (
          <li className="growth-step" key={step.label}>
            <span className="growth-step__node">
              <Icon name={step.icon} />
            </span>
            <span className="growth-step__count">0{index + 1}</span>
            <h3>{step.label}</h3>
            <p>{step.detail}</p>
          </li>
        ))}
      </ol>
      <div className="growth-loop__footnote">
        <span className="growth-loop__cycle"><Icon name="refresh" /></span>
        <p>Then take what you learned into the next conversation.</p>
      </div>
    </div>
  );
}

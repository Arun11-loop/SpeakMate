import Link from "next/link";
import { Icon } from "@/components/icon";
import type { PracticeScenario } from "@/features/practice/scenarios";

function ScenarioCardContent({ scenario }: { scenario: PracticeScenario }) {
  return (
    <>
      <div className="scenario-card__topline">
        <span className="scenario-card__icon"><Icon name={scenario.icon} /></span>
        <span className="scenario-card__number">{scenario.number}</span>
      </div>
      <div>
        <p className="scenario-card__audience">{scenario.focus}</p>
        <h3>{scenario.title}</h3>
        <p className="scenario-card__description">{scenario.description}</p>
      </div>
      <span aria-hidden="true" className="scenario-card__line" />
    </>
  );
}

export function ScenarioCard({ scenario }: { scenario: PracticeScenario }) {
  return (
    <Link
      aria-label={`Configure ${scenario.title} practice`}
      className={`scenario-card scenario-card--${scenario.tone} scenario-card--link`}
      href={`/practice?scenario=${scenario.id}`}
    >
      <ScenarioCardContent scenario={scenario} />
      <span aria-hidden="true" className="scenario-card__link-hint">Choose this scenario <Icon name="chevron-right" /></span>
    </Link>
  );
}

export function ScenarioChoice({
  scenario,
  checked,
  onChange,
}: {
  scenario: PracticeScenario;
  checked: boolean;
  onChange: (scenarioId: PracticeScenario["id"]) => void;
}) {
  return (
    <label className={`scenario-card scenario-card--choice scenario-card--${scenario.tone}${checked ? " is-selected" : ""}`}>
      <input
        aria-label={`Select ${scenario.title}`}
        checked={checked}
        className="scenario-card__radio-input"
        name="scenario"
        onChange={() => onChange(scenario.id)}
        required
        type="radio"
        value={scenario.id}
      />
      <ScenarioCardContent scenario={scenario} />
      <span aria-hidden="true" className="scenario-card__selection-mark"><Icon name="check" /></span>
    </label>
  );
}

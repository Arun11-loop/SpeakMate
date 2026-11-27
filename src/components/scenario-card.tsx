import { Icon, type IconName } from "@/components/icon";

export type Scenario = {
  number: string;
  title: string;
  description: string;
  audience: string;
  icon: IconName;
  tone: "lavender" | "teal" | "rose" | "amber";
};

export function ScenarioCard({ scenario }: { scenario: Scenario }) {
  return (
    <article className={`scenario-card scenario-card--${scenario.tone}`}>
      <div className="scenario-card__topline">
        <span className="scenario-card__icon"><Icon name={scenario.icon} /></span>
        <span className="scenario-card__number">{scenario.number}</span>
      </div>
      <div>
        <p className="scenario-card__audience">{scenario.audience}</p>
        <h3>{scenario.title}</h3>
        <p className="scenario-card__description">{scenario.description}</p>
      </div>
      <span aria-hidden="true" className="scenario-card__line" />
    </article>
  );
}

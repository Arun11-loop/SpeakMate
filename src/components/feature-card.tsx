import { Icon, type IconName } from "@/components/icon";

export type Feature = {
  number: string;
  title: string;
  description: string;
  icon: IconName;
};

export function FeatureCard({ feature }: { feature: Feature }) {
  return (
    <article className="feature-card">
      <div className="feature-card__topline">
        <span className="feature-card__icon"><Icon name={feature.icon} /></span>
        <span className="feature-card__number">{feature.number}</span>
      </div>
      <h3>{feature.title}</h3>
      <p>{feature.description}</p>
      <span className="feature-card__status"><span /> Planned capability</span>
    </article>
  );
}

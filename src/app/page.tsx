import { FeatureCard, type Feature } from "@/components/feature-card";
import { GrowthLoop } from "@/components/growth-loop";
import { Icon } from "@/components/icon";
import { ScenarioCard, type Scenario } from "@/components/scenario-card";
import { SectionHeading } from "@/components/section-heading";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { VoiceOrb } from "@/components/voice-orb";

const scenarios: Scenario[] = [
  {
    number: "01",
    title: "Campus Interview",
    audience: "Tell your story",
    description: "Shape clear, grounded answers about your skills, choices and ambitions.",
    icon: "briefcase",
    tone: "lavender",
  },
  {
    number: "02",
    title: "Technical Project",
    audience: "Make ideas clear",
    description: "Explain your decisions and trade-offs to people with different backgrounds.",
    icon: "layers",
    tone: "teal",
  },
  {
    number: "03",
    title: "Everyday Conversation",
    audience: "Find your flow",
    description: "Practice introductions, networking and the small moments at work.",
    icon: "chat",
    tone: "rose",
  },
  {
    number: "04",
    title: "Classroom Discussion",
    audience: "Share your thinking",
    description: "Bring questions, reasoning and ideas into the conversation with confidence.",
    icon: "book-open",
    tone: "amber",
  },
];

const features: Feature[] = [
  {
    number: "01",
    title: "Natural voice conversations",
    description: "An optional conversational partner for spoken practice, with a keyless path when real-time AI is unavailable.",
    icon: "chat",
  },
  {
    number: "02",
    title: "The Growth Loop",
    description: "Use evidence from one attempt to try a change, compare what shifted and carry the learning into a new setting.",
    icon: "refresh",
  },
  {
    number: "03",
    title: "Difficulty that adapts",
    description: "Adjust scenario complexity, time pressure, hints and coaching depth as you become more independent.",
    icon: "compass",
  },
  {
    number: "04",
    title: "Technical ideas, human words",
    description: "Practice explaining engineering ideas to an interviewer, a teammate or a nontechnical audience.",
    icon: "network",
  },
  {
    number: "05",
    title: "A learner-owned skill profile",
    description: "See strengths across communication skills using only observations the practice can support, and stay in control of your progress.",
    icon: "spark",
  },
];

function ScenarioSection() {
  return (
    <section aria-labelledby="scenarios-title" className="section section--scenarios" id="scenarios">
      <div className="page-container">
        <div className="scenario-heading-row">
          <SectionHeading
            description="The best words are the ones that sound like you. Start with a moment you want to feel more ready for."
            eyebrow="Practice for real life"
            id="scenarios-title"
            title="Where would you like to speak up?"
          />
          <p className="section-aside">Four familiar places to begin.<br />More confidence, one conversation at a time.</p>
        </div>
        <div className="scenario-grid">
          {scenarios.map((scenario) => <ScenarioCard key={scenario.number} scenario={scenario} />)}
        </div>
        <p className="preview-note"><span /> Scenario practice is part of the product direction. Interactive sessions are not available in this preview.</p>
      </div>
    </section>
  );
}

function GrowthSection() {
  return (
    <section aria-labelledby="growth-title" className="section section--growth" id="growth-loop">
      <div className="page-container">
        <div className="growth-section__intro">
          <SectionHeading
            description="Speaking gets stronger through doing. Each pass gives you a chance to notice one thing, make a choice and carry it forward."
            eyebrow="A practice rhythm"
            id="growth-title"
            title="Growth happens in the retry."
          />
          <span className="section-index">01 <i /> A repeatable path</span>
        </div>
        <GrowthLoop />
      </div>
    </section>
  );
}

function ApproachSection() {
  return (
    <section aria-labelledby="approach-title" className="section section--approach" id="approach">
      <div className="page-container">
        <div className="approach-heading">
          <SectionHeading
            description="SpeakMate is being built around practice that respects your voice, your pace and the evidence from what you actually said."
            eyebrow="Thoughtful by design"
            id="approach-title"
            title="Support that helps you need less of it."
          />
          <span className="direction-label"><span /> Product direction · planned capabilities</span>
        </div>
        <div className="feature-grid">
          {features.map((feature) => <FeatureCard feature={feature} key={feature.number} />)}
        </div>
        <div className="approach-values" aria-label="SpeakMate design principles">
          <span><Icon name="users" /> Inclusive by default</span>
          <span><Icon name="check" /> Evidence before advice</span>
          <span><Icon name="spark" /> Assistance that fades</span>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader />
      <main id="main-content">
        <section aria-labelledby="hero-title" className="hero" id="top">
          <div aria-hidden="true" className="hero__glow" />
          <div className="page-container hero__inner">
            <div className="hero__copy">
              <p className="eyebrow hero__eyebrow"><span className="eyebrow__spark">✳</span> Practice for the moments that matter</p>
              <h1 id="hero-title">Your knowledge<br />deserves a <em>voice.</em></h1>
              <p className="hero__tagline">From knowledge to expression.<br className="desktop-break" /> From assistance to independence.</p>
              <p className="hero__description">
                Build confidence for interviews, classrooms and conversations at work—while keeping your words and choices your own.
              </p>
              <div className="hero__actions">
                <a className="button button--primary" href="#scenarios">
                  Start speaking <Icon className="icon" name="arrow-up-right" />
                </a>
                <a className="text-link" href="#growth-loop">Explore the Growth Loop <span aria-hidden="true">↓</span></a>
              </div>
              <div className="hero__signals" aria-label="Design priorities">
                <span><i /> Practice-first</span>
                <span><i /> Made for Indian voices</span>
                <span><i /> Your words, always</span>
              </div>
            </div>
            <div className="hero__visual">
              <VoiceOrb />
              <span className="visual-annotation visual-annotation--top">FIND YOUR RHYTHM <i /></span>
              <span className="visual-annotation visual-annotation--bottom"><i /> A SPACE TO PRACTICE</span>
            </div>
          </div>
          <div className="hero__edge page-container"><span>SpeakMate / 01</span><span>Made for the words you want to say</span></div>
        </section>
        <ScenarioSection />
        <GrowthSection />
        <ApproachSection />
        <section className="closing-cta" aria-labelledby="closing-title">
          <div className="closing-cta__ornament" aria-hidden="true"><span /><span /><span /></div>
          <div className="page-container closing-cta__inner">
            <p className="eyebrow">The next conversation is yours</p>
            <h2 id="closing-title">Give your knowledge<br />room to <em>be heard.</em></h2>
            <a className="button button--primary" href="#scenarios">Choose a moment to practice <Icon className="icon" name="arrow-up-right" /></a>
            <p className="closing-cta__note">A quiet preview today. A more confident voice, one step at a time.</p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

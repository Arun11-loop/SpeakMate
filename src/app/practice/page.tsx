import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { SectionHeading } from "@/components/section-heading";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { PracticeConfigurator } from "@/features/practice/practice-configurator";
import { getScenario, validatePracticeConfiguration, type ScenarioId } from "@/features/practice/scenarios";

export const metadata: Metadata = {
  title: "Set up a practice | SpeakMate",
  description: "Choose a communication scenario and configure browser-based SpeakMate voice or typed practice.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function ScenarioConfigurator({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const rawScenario = params.scenario;
  const initialConfiguration = validatePracticeConfiguration(params);
  const initialScenario = initialConfiguration?.scenarioId ?? (
    typeof rawScenario === "string" && getScenario(rawScenario) ? rawScenario as ScenarioId : undefined
  );
  const invalidScenarioLink = rawScenario !== undefined && initialScenario === undefined;

  return (
    <PracticeConfigurator
      initialScenarioId={initialScenario}
      initialConfiguration={initialConfiguration}
      invalidScenarioLink={invalidScenarioLink}
    />
  );
}

export default function PracticePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <SiteHeader />
      <main className="practice-page" id="main-content">
        <div className="page-container">
          <nav aria-label="Breadcrumb" className="breadcrumb">
            <Link href="/">SpeakMate</Link><Icon name="chevron-right" /><span>Practice setup</span>
          </nav>
          <div className="practice-page__intro">
            <SectionHeading
              as="h1"
              description="Choose a situation, set your support and language preferences, then practice with browser speech or the typed alternative. Browser prompts are predefined with adjustable support. Optional Gemini Live offers conversational coaching and language guidance."
              eyebrow="A practice that starts with you"
              id="practice-title"
              title="Set up your practice."
            />
            <div className="phase-stamp"><span /> Browser voice or typed practice</div>
          </div>
          <Suspense fallback={<p className="route-loading" role="status">Loading practice settings…</p>}>
            <ScenarioConfigurator searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

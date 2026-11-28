import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { VoiceStudio } from "@/features/practice/voice-studio";
import {
  configurationToSearchParams,
  getScenario,
  validatePracticeConfiguration,
} from "@/features/practice/scenarios";

export const metadata: Metadata = {
  title: "Voice practice studio | SpeakMate",
  description: "Browser-based voice and typed communication practice with SpeakMate scenario prompts.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function ConfiguredStudio({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const configuration = validatePracticeConfiguration(params);
  const scenario = configuration ? getScenario(configuration.scenarioId) : undefined;

  if (!configuration || !scenario) {
    return (
      <section aria-labelledby="invalid-studio-title" className="studio-card studio-card--invalid">
        <span className="studio-invalid-icon"><Icon name="compass" /></span>
        <p className="eyebrow">Setup not found</p>
        <h1 id="invalid-studio-title">Choose a practice<br /><em>to get started.</em></h1>
        <p className="studio-intro">
          This studio link is missing a scenario or has an invalid configuration. Nothing has been started. Return to setup and choose a valid scenario and preferences.
        </p>
        <Link className="button button--primary" href="/practice">
          Go to practice setup <Icon className="icon" name="arrow-up-right" />
        </Link>
      </section>
    );
  }

  return <VoiceStudio key={configurationToSearchParams(configuration).toString()} scenario={scenario} configuration={configuration} />;
}

export default function StudioPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <SiteHeader />
      <main className="studio-page studio-page--interactive" id="main-content">
        <div className="page-container studio-page__container studio-page__container--wide">
          <nav aria-label="Breadcrumb" className="breadcrumb">
            <Link href="/">SpeakMate</Link><Icon name="chevron-right" /><span>Voice practice studio</span>
          </nav>
          <Suspense fallback={<p className="route-loading" role="status">Loading practice setup…</p>}>
            <ConfiguredStudio searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

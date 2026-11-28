"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { ScenarioChoice } from "@/components/scenario-card";
import {
  configurationToSearchParams,
  difficultyOptions,
  getScenario,
  practiceScenarios,
  technicalAudienceOptions,
  validatePracticeConfiguration,
  type Difficulty,
  type LanguagePreference,
  type PracticeConfiguration,
  type ScenarioId,
  type TechnicalAudience,
} from "@/features/practice/scenarios";

const languageOptions: readonly {
  id: LanguagePreference;
  label: string;
  note: string;
}[] = [
  { id: "english", label: "English", note: "Scenario prompts in English." },
  { id: "english-kannada", label: "English with Kannada assistance", note: "Browser Practice uses English prompts; optional Gemini Live can offer Kannada scaffolding on request." },
];

export function PracticeConfigurator({
  initialScenarioId,
  initialConfiguration,
  invalidScenarioLink = false,
}: {
  initialScenarioId?: ScenarioId;
  initialConfiguration?: PracticeConfiguration;
  invalidScenarioLink?: boolean;
}) {
  const router = useRouter();
  const [scenarioId, setScenarioId] = useState<ScenarioId | undefined>(initialScenarioId);
  const [difficulty, setDifficulty] = useState<Difficulty>(initialConfiguration?.difficulty ?? "guided");
  const [language, setLanguage] = useState<LanguagePreference>(initialConfiguration?.language ?? "english");
  const [technicalAudience, setTechnicalAudience] = useState<TechnicalAudience>(initialConfiguration?.technicalAudience ?? "technical-interviewer");
  const [submitError, setSubmitError] = useState<string | undefined>();
  const selectedScenario = getScenario(scenarioId);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(undefined);
    if (!scenarioId) {
      setSubmitError("Choose a scenario before continuing.");
      return;
    }

    const configurationInput = {
      scenario: scenarioId,
      difficulty,
      language,
      ...(scenarioId === "technical-project" ? { audience: technicalAudience } : {}),
    };
    const configuration = validatePracticeConfiguration(configurationInput);
    if (!configuration) {
      setSubmitError("We couldn’t validate those settings. Review your choices and try again.");
      return;
    }

    const params = configurationToSearchParams(configuration);
    router.push(`/studio?${params.toString()}`);
  }

  return (
    <form className="practice-configurator" onSubmit={handleSubmit}>
      {invalidScenarioLink ? (
        <p className="form-notice form-notice--warning" role="status">
          That scenario link is missing or invalid. Choose one of the four scenarios below to continue.
        </p>
      ) : null}

      <fieldset className="practice-fieldset practice-fieldset--scenarios">
        <legend><span className="form-step">01</span> Choose a scenario</legend>
        <p className="fieldset-description">Pick the moment you would like to prepare for.</p>
        <div className="scenario-grid scenario-grid--choices">
          {practiceScenarios.map((scenario) => (
            <ScenarioChoice
              checked={scenarioId === scenario.id}
              key={scenario.id}
              onChange={setScenarioId}
              scenario={scenario}
            />
          ))}
        </div>
      </fieldset>

      <div className="practice-config-grid">
        <fieldset className="practice-fieldset">
          <legend><span className="form-step">02</span> Practice support</legend>
          <p className="fieldset-description">Choose how much structure you would like while practising.</p>
          <p className="preference-note"><Icon name="spark" /> Browser Practice changes the visible support cues. Gemini Live receives your preference as guidance; it may vary.</p>
          <div className="radio-card-list">
            {difficultyOptions.map((option) => (
              <label className={`radio-card${difficulty === option.id ? " is-selected" : ""}`} key={option.id}>
                <input
                  checked={difficulty === option.id}
                  name="difficulty"
                  onChange={() => setDifficulty(option.id)}
                  type="radio"
                  value={option.id}
                />
                <span aria-hidden="true" className="radio-card__control" />
                <span className="radio-card__copy">
                  <strong>{option.label}</strong>
                  <span>{option.support}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="practice-fieldset">
          <legend><span className="form-step">03</span> Language preference</legend>
          <p className="fieldset-description">Choose the language preference you would like associated with this setup.</p>
          <p className="preference-note"><Icon name="spark" /> A preference is not a claim that language assistance is available.</p>
          <div className="radio-card-list">
            {languageOptions.map((option) => (
              <label className={`radio-card${language === option.id ? " is-selected" : ""}`} key={option.id}>
                <input
                  checked={language === option.id}
                  name="language"
                  onChange={() => setLanguage(option.id)}
                  type="radio"
                  value={option.id}
                />
                <span aria-hidden="true" className="radio-card__control" />
                <span className="radio-card__copy">
                  <strong>{option.label}</strong>
                  <span>{option.note}</span>
                </span>
                {option.id === "english-kannada" ? <span className="preference-tag">Preference only</span> : null}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {selectedScenario?.id === "technical-project" ? (
        <fieldset className="practice-fieldset practice-fieldset--audience">
          <legend><span className="form-step">04</span> Who are you explaining it to?</legend>
          <p className="fieldset-description">Choose the audience for your technical project explanation.</p>
          <div className="audience-options">
            {technicalAudienceOptions.map((option) => (
              <label className={`audience-option${technicalAudience === option.id ? " is-selected" : ""}`} key={option.id}>
                <input
                  checked={technicalAudience === option.id}
                  name="audience"
                  onChange={() => setTechnicalAudience(option.id)}
                  type="radio"
                  value={option.id}
                />
                <span aria-hidden="true" className="radio-card__control" />
                <span className="audience-option__copy">
                  <strong>{option.label}</strong>
                  <span>{option.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {selectedScenario ? (
        <section aria-labelledby="scenario-preview-title" className="scenario-preview">
          <div className="scenario-preview__heading">
            <p className="eyebrow">Your starting point</p>
            <span className="duration-pill">Suggested · {selectedScenario.durationMinutes} min</span>
          </div>
          <h2 id="scenario-preview-title">{selectedScenario.title}</h2>
          <p className="scenario-preview__objective"><strong>Objective</strong> {selectedScenario.objective}</p>
          <div className="scenario-preview__prompt">
            <span className="prompt-mark" aria-hidden="true">“</span>
            <div>
              <p className="scenario-preview__prompt-label">Initial practice prompt</p>
              <p>{selectedScenario.initialPrompt}</p>
            </div>
          </div>
        </section>
      ) : null}

      {submitError ? <p className="form-error" role="alert">{submitError}</p> : null}
      <div className="practice-submit-row">
        <p><span className="status-dot" /> No microphone is used during setup.</p>
        <button className="button button--primary practice-continue" disabled={!selectedScenario} type="submit">
          Continue to Studio <Icon className="icon" name="arrow-up-right" />
        </button>
      </div>
    </form>
  );
}

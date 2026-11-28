export type LiveTranscription = { text?: string; finished?: boolean };

export type LiveServerMessageShape = {
  setupComplete?: unknown;
  goAway?: unknown;
  serverContent?: {
    interrupted?: boolean;
    generationComplete?: boolean;
    turnComplete?: boolean;
    waitingForInput?: boolean;
    inputTranscription?: LiveTranscription;
    interimInputTranscription?: LiveTranscription;
    outputTranscription?: LiveTranscription;
    modelTurn?: { parts?: Array<{ text?: string; inlineData?: { data?: string; mimeType?: string } }> };
  };
};

export type ParsedLiveMessage = {
  setupComplete: boolean;
  goAway: boolean;
  interrupted: boolean;
  inputInterim?: string;
  inputFinal?: string;
  inputFinished: boolean;
  coachText?: string;
  audioParts: Array<{ data: string; mimeType?: string }>;
  generationComplete: boolean;
  turnComplete: boolean;
  waitingForInput: boolean;
};

/** Merge cumulative snapshots and incremental fragments without repeating overlap. */
export function mergeTranscriptText(current: string, incoming: string): string {
  const left = current.trim();
  const right = incoming.trim();
  if (!right || left === right || left.startsWith(right)) return left;
  if (!left || right.startsWith(left)) return right;

  const leftWords = left.split(/\s+/);
  const rightWords = right.split(/\s+/);
  const maxOverlap = Math.min(leftWords.length, rightWords.length);
  for (let size = maxOverlap; size > 0; size -= 1) {
    const suffix = leftWords.slice(-size).join(" ").toLocaleLowerCase();
    const prefix = rightWords.slice(0, size).join(" ").toLocaleLowerCase();
    if (suffix === prefix) return [...leftWords, ...rightWords.slice(size)].join(" ");
  }
  return `${left} ${right}`.trim();
}

export function isDuplicateFinalTranscript(currentDraft: string, incoming: string, previousFinal: string): boolean {
  const draft = currentDraft.trim().toLocaleLowerCase();
  const next = incoming.trim().toLocaleLowerCase();
  const previous = previousFinal.trim().toLocaleLowerCase();
  return Boolean(next && !draft && previous && next === previous);
}

export function parseLiveServerMessage(message: LiveServerMessageShape): ParsedLiveMessage {
  const content = message.serverContent;
  const parts = content?.modelTurn?.parts ?? [];
  const textParts = parts.map((part) => part.text?.trim() ?? "").filter(Boolean);
  const audioParts = parts.flatMap((part) => typeof part.inlineData?.data === "string" && part.inlineData.data
    ? [{ data: part.inlineData.data, mimeType: part.inlineData.mimeType }]
    : []);
  const outputText = content?.outputTranscription?.text?.trim() || textParts.join(" ");
  const inputTranscription = content?.inputTranscription;
  const inputText = inputTranscription?.text?.trim();
  const inputIsUnfinished = inputTranscription?.finished === false;
  const rawInterim = content?.interimInputTranscription?.text?.trim();
  const interimText = inputIsUnfinished
    ? mergeTranscriptText(rawInterim ?? "", inputText ?? "")
    : rawInterim;
  const finalText = inputIsUnfinished ? undefined : inputText;

  return {
    setupComplete: message.setupComplete !== undefined,
    goAway: message.goAway !== undefined,
    interrupted: content?.interrupted === true,
    ...(interimText ? { inputInterim: interimText } : {}),
    ...(finalText ? { inputFinal: finalText } : {}),
    inputFinished: inputTranscription?.finished === true,
    ...(outputText ? { coachText: outputText } : {}),
    audioParts,
    generationComplete: content?.generationComplete === true,
    turnComplete: content?.turnComplete === true,
    waitingForInput: content?.waitingForInput === true,
  };
}

export type LiveTurnAccumulator = {
  learnerDraft: string;
  coachDraft: string;
  hasFinalSegment: boolean;
  hasUnfinishedSegment: boolean;
  lastFinalSegment: string;
  committedLearnerEntryId: string | null;
  coachReplying: boolean;
};

export function createLiveTurnAccumulator(): LiveTurnAccumulator {
  return {
    learnerDraft: "",
    coachDraft: "",
    hasFinalSegment: false,
    hasUnfinishedSegment: false,
    lastFinalSegment: "",
    committedLearnerEntryId: null,
    coachReplying: false,
  };
}

export type LiveTurnReduction = {
  state: LiveTurnAccumulator;
  learnerEntriesToCommit: Array<{ id: string; text: string; completion: "completed" | "incomplete" }>;
  learnerEntryToAmend?: { id: string; appendText: string };
  coachMessagesToCommit: string[];
};

/**
 * Aggregates streaming interim and finalized transcription segments into one
 * conversational learner response per turn, preventing VAD pause chunks from
 * inflating completed response counts.
 */
export function advanceLiveTurn(
  previous: LiveTurnAccumulator,
  parsed: ParsedLiveMessage,
  allocateEntryId: () => string,
): LiveTurnReduction {
  let state: LiveTurnAccumulator = { ...previous };
  const learnerEntriesToCommit: LiveTurnReduction["learnerEntriesToCommit"] = [];
  let learnerEntryToAmend: LiveTurnReduction["learnerEntryToAmend"];
  const coachMessagesToCommit: string[] = [];

  if (parsed.interrupted) {
    if (state.learnerDraft.trim() && state.committedLearnerEntryId === null) {
      learnerEntriesToCommit.push({
        id: allocateEntryId(),
        text: state.learnerDraft.trim(),
        completion: state.hasFinalSegment ? "completed" : "incomplete",
      });
    }
    if (state.coachDraft.trim()) coachMessagesToCommit.push(state.coachDraft.trim());
    state = createLiveTurnAccumulator();
  }

  if (parsed.inputInterim && state.committedLearnerEntryId === null) {
    state = {
      ...state,
      learnerDraft: mergeTranscriptText(state.learnerDraft, parsed.inputInterim),
      hasUnfinishedSegment: true,
      lastFinalSegment: "",
    };
  }

  if (parsed.inputFinal || parsed.inputFinished) {
    const incoming = parsed.inputFinal ?? "";
    if (state.committedLearnerEntryId !== null && state.coachReplying) {
      if (incoming && !isDuplicateFinalTranscript("", incoming, state.lastFinalSegment)) {
        learnerEntryToAmend = { id: state.committedLearnerEntryId, appendText: incoming };
        state = { ...state, lastFinalSegment: incoming };
      }
    } else if (!incoming || !isDuplicateFinalTranscript(state.learnerDraft, incoming, state.lastFinalSegment)) {
      const merged = incoming ? mergeTranscriptText(state.learnerDraft, incoming) : state.learnerDraft;
      state = {
        ...state,
        learnerDraft: merged,
        hasFinalSegment: true,
        hasUnfinishedSegment: false,
        lastFinalSegment: incoming || state.lastFinalSegment,
      };
    }
  }

  if (parsed.coachText) {
    state = {
      ...state,
      coachReplying: true,
      coachDraft: mergeTranscriptText(state.coachDraft, parsed.coachText),
    };
  }

  if (parsed.audioParts.length > 0) {
    state = { ...state, coachReplying: true };
  }

  if ((parsed.coachText || parsed.audioParts.length > 0) && state.learnerDraft.trim() && state.committedLearnerEntryId === null) {
    const id = allocateEntryId();
    learnerEntriesToCommit.push({ id, text: state.learnerDraft.trim(), completion: "completed" });
    state = {
      ...state,
      learnerDraft: "",
      hasFinalSegment: false,
      hasUnfinishedSegment: false,
      committedLearnerEntryId: id,
    };
  }

  if (parsed.turnComplete) {
    if (state.learnerDraft.trim() && state.committedLearnerEntryId === null) {
      learnerEntriesToCommit.push({
        id: allocateEntryId(),
        text: state.learnerDraft.trim(),
        completion: "completed",
      });
    }
    if (state.coachDraft.trim()) coachMessagesToCommit.push(state.coachDraft.trim());
    state = createLiveTurnAccumulator();
  }

  return {
    state,
    learnerEntriesToCommit,
    ...(learnerEntryToAmend ? { learnerEntryToAmend } : {}),
    coachMessagesToCommit,
  };
}

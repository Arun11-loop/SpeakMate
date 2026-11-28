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
  const finalText = content?.inputTranscription?.text?.trim();
  const interimText = content?.interimInputTranscription?.text?.trim();

  return {
    setupComplete: message.setupComplete !== undefined,
    goAway: message.goAway !== undefined,
    interrupted: content?.interrupted === true,
    ...(interimText ? { inputInterim: interimText } : {}),
    ...(finalText ? { inputFinal: finalText } : {}),
    ...(outputText ? { coachText: outputText } : {}),
    audioParts,
    generationComplete: content?.generationComplete === true,
    turnComplete: content?.turnComplete === true,
    waitingForInput: content?.waitingForInput === true,
  };
}

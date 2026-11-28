import type { SessionMode } from "@/features/practice/session-machine";

export type TranscriptSource = "speech" | "typed";
export type RecognitionSource = "browser" | "gemini";
export type TranscriptCompletion = "completed" | "incomplete";

export type TranscriptEntry = {
  id: string;
  promptIndex: number;
  prompt: string;
  text: string;
  source: TranscriptSource;
  createdAt: number;
  listeningDurationMs: number;
  completion: TranscriptCompletion;
  originalText?: string;
  recognitionSource?: RecognitionSource;
  /** Set when a provider transcript has no reliable per-learner listening timer. */
  durationUnavailable?: true;
  corrected: boolean;
};

export type RecognitionSegment = {
  isFinal: boolean;
  text: string;
};

export type RecognitionTranscriptBuffer = {
  finalByIndex: Readonly<Record<number, string>>;
  interimByIndex: Readonly<Record<number, string>>;
};

export const emptyRecognitionBuffer = (): RecognitionTranscriptBuffer => ({
  finalByIndex: {},
  interimByIndex: {},
});

export function mergeRecognitionSegments(
  buffer: RecognitionTranscriptBuffer,
  resultIndex: number,
  results: readonly RecognitionSegment[],
  resultIndexOffset = 0,
): RecognitionTranscriptBuffer {
  const finalByIndex = { ...buffer.finalByIndex };
  const interimByIndex = { ...buffer.interimByIndex };
  const startIndex = Math.max(0, resultIndex);

  for (let index = startIndex; index < results.length; index += 1) {
    const segment = results[index];
    const text = segment.text.trim();
    const outputIndex = index + resultIndexOffset;

    if (segment.isFinal) {
      delete interimByIndex[outputIndex];
      if (text) finalByIndex[outputIndex] = text;
      else delete finalByIndex[outputIndex];
    } else if (finalByIndex[outputIndex] === undefined) {
      if (text) interimByIndex[outputIndex] = text;
      else delete interimByIndex[outputIndex];
    }
  }

  return { finalByIndex, interimByIndex };
}

function joinSegments(segments: Readonly<Record<number, string>>): string {
  return Object.entries(segments)
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([, text]) => text.trim())
    .filter(Boolean)
    .join(" ");
}

export function getFinalTranscript(buffer: RecognitionTranscriptBuffer): string {
  return joinSegments(buffer.finalByIndex);
}

export function getInterimTranscript(buffer: RecognitionTranscriptBuffer): string {
  return joinSegments(buffer.interimByIndex);
}

export function createTranscriptEntry(input: {
  id: string;
  promptIndex: number;
  prompt: string;
  text: string;
  mode: SessionMode;
  createdAt: number;
  listeningDurationMs: number;
  completion?: TranscriptCompletion;
}): TranscriptEntry {
  const text = input.text.trim();
  return {
    id: input.id,
    promptIndex: input.promptIndex,
    prompt: input.prompt,
    text,
    source: input.mode === "voice" ? "speech" : "typed",
    createdAt: input.createdAt,
    listeningDurationMs: input.mode === "voice" ? input.listeningDurationMs : 0,
    completion: input.completion ?? "completed",
    ...(input.mode === "voice" ? { originalText: text } : {}),
    corrected: false,
  };
}

/** Build the speech entry before queuing any asynchronous React state update. */
export function createSpeechTranscriptSnapshot(input: {
  id: string;
  promptIndex: number;
  prompt: string;
  text: string;
  createdAt: number;
  listeningDurationMs: number;
  completion?: TranscriptCompletion;
}): TranscriptEntry {
  return createTranscriptEntry({ ...input, mode: "voice" });
}

export function correctTranscriptEntry(
  entries: readonly TranscriptEntry[],
  id: string,
  text: string,
): TranscriptEntry[] {
  return entries.map((entry) => entry.id === id
    ? { ...entry, text, corrected: true }
    : entry);
}

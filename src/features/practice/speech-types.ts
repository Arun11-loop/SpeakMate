export type BrowserSpeechAlternative = {
  transcript: string;
  confidence?: number;
};

export interface BrowserSpeechResult extends ArrayLike<BrowserSpeechAlternative> {
  isFinal: boolean;
}

export interface BrowserSpeechResultEvent extends Event {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechResult>;
}

export interface BrowserSpeechErrorEvent extends Event {
  error: string;
  message?: string;
}

export interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: ((event: Event) => void) | null;
  onresult: ((event: BrowserSpeechResultEvent) => void) | null;
  onerror: ((event: BrowserSpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

declare global {
  interface Window {
    SpeechRecognition?: BrowserSpeechRecognitionConstructor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
  }
}

export {};

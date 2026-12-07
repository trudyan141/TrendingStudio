export type AiExecutionMode = 'antigravity' | 'hybrid' | 'gemini_web';

export interface LlmConfig {
  aiExecutionMode: AiExecutionMode;
  geminiWebAutoPipeline: boolean;
  geminiWebEnhanced: boolean;
  geminiWebKeepOpen: boolean;
}

export interface GeminiWebStatus {
  profileExists: boolean;
  browserOpen: boolean;
  loggedIn: boolean;
  busy: boolean;
  lastVerifiedAt: string | null;
  profileDir: string;
  note: string;
}

export interface GeminiWebSendOptions {
  prompt: string;
  files?: string[];
  /** Keep the current chat thread instead of starting a new chat (for JSON retry follow-ups). */
  followUp?: boolean;
  /** Optional explicit Gemini Web conversation URL (`https://gemini.google.com/app/<id>`) to resume. */
  chatUrl?: string;
  timeoutMs?: number;
  /** Bring Chrome window to front? Default false so user stays on their current tab/app. */
  bringToFront?: boolean;
  onProgress?: (pct: number, message: string) => void;
}

export interface GeminiWebSendResult {
  text: string;
  elapsedMs: number;
  url: string;
}

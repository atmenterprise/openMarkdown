export type ProviderId = 'openrouter' | 'anthropic' | 'openai' | 'gemini' | 'custom';

export type Connection = {
  provider: ProviderId;
  /** The only address the key is ever sent to. */
  baseUrl: string;
  /** May be empty for a custom server that needs none. */
  key: string;
  model: string;
  /** Longest reply the model allows, when the provider says. */
  maxOutput?: number;
};

export type ModelInfo = { id: string; label: string; maxOutput?: number };
export type ChatMessage = { role: 'user' | 'assistant'; content: string };
export type ChatRequest = {
  system?: string;
  messages: ChatMessage[];
  signal: AbortSignal;
  /** Called with each new piece of text. */
  onText: (text: string) => void;
};
export type ChatResult = {
  text: string;
  /** `complete` is the only outcome whose text is safe to put into a document. */
  outcome: 'complete' | 'cut-short' | 'refused';
  /** The model that answered, as the provider reports it. */
  model: string;
  inputTokens?: number;
  outputTokens?: number;
};
export type Provider = {
  listModels: (signal?: AbortSignal) => Promise<ModelInfo[]>;
  chat: (request: ChatRequest) => Promise<ChatResult>;
};

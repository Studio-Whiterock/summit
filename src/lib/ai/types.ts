import type { ProviderId } from '../types';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface CompletionRequest {
  system: string;
  messages: ChatMessage[];
  schema?: { name: string; json: object };
  maxTokens?: number;
}

/** `text` is a JSON string when a schema was given. */
export interface CompletionResult {
  text: string;
  usage: { inputTokens: number; outputTokens: number };
}

export interface CallOptions {
  apiKey: string;
  model: string;
  signal?: AbortSignal;
}

export interface Provider {
  id: ProviderId;
  complete(req: CompletionRequest, o: CallOptions): Promise<CompletionResult>;
  listModels(apiKey: string): Promise<string[]>;
  testKey(apiKey: string): Promise<void>;
}

export const DEFAULT_MAX_TOKENS = 16000;

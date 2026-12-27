/** The model providers a user can connect with their own key. Requests go straight from the browser to the provider. */
import { openaiCompatible } from './openaiCompatible';
import type { Connection, Provider, ProviderId } from './types';

export const providers: Record<ProviderId, { label: string; baseUrl: string; keyUrl?: string; keyHint: string; defaultModel?: string }> = {
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', keyHint: '' },
  anthropic: { label: 'Claude', baseUrl: 'https://api.anthropic.com', keyUrl: 'https://platform.claude.com/settings/keys', keyHint: 'sk-ant-…', defaultModel: 'claude-opus-5-6' },
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', keyUrl: 'https://platform.openai.com/api-keys', keyHint: 'sk-…' },
  gemini: { label: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', keyUrl: 'https://aistudio.google.com/apikey', keyHint: 'Key from Google AI Studio' },
  custom: { label: 'OpenAI-compatible', baseUrl: '', keyHint: 'Leave empty if your server needs none' },
};

/** What to call the destination in the UI: the provider, or the host for a custom address. */
export function providerName({ provider, baseUrl }: Pick<Connection, 'provider' | 'baseUrl'>) {
  return provider === 'custom' ? new URL(baseUrl).host : providers[provider].label;
}

export async function openProvider(connection: Connection): Promise<Provider> {
  if (connection.provider !== 'anthropic') return openaiCompatible(connection);
  const { anthropic } = await import('./anthropic');
  return anthropic(connection);
}

/** Claude through the official SDK. Loaded on demand (see providers.ts), so the SDK stays out of the main bundle. */
import Anthropic from '@anthropic-ai/sdk';
import { explainFailure, isAbort, ModelError } from './errors';
import type { Connection, Provider } from './types';

/** Room for thinking and a long document; used when the model's own limit is not known. */
const defaultMaxOutput = 16_000;
const maxOutputCap = 64_000;

function explain(error: unknown): unknown {
  if (isAbort(error) || error instanceof Anthropic.APIUserAbortError) return new DOMException('Stopped', 'AbortError');
  if (error instanceof Anthropic.APIConnectionError) return explainFailure('Claude', undefined);
  if (error instanceof Anthropic.APIError) {
    const body = error.error as { error?: { message?: string } } | undefined;
    // An error inside a running stream carries no HTTP status.
    if (error.status === undefined) return new ModelError(`Claude stopped the reply: ${body?.error?.message ?? error.message}`);
    return explainFailure('Claude', error.status, body?.error?.message ?? '');
  }
  return error;
}

export function anthropic({ baseUrl, key, model, maxOutput }: Connection): Provider {
  // The key is the user's own and stays in this page's memory, which is what this SDK option asks us to confirm.
  const client = new Anthropic({ apiKey: key, baseURL: baseUrl, dangerouslyAllowBrowser: true, maxRetries: 1 });
  return {
    async listModels(signal) {
      try {
        const models = [];
        for await (const item of client.models.list({ limit: 100 }, { signal })) {
          models.push({ id: item.id, label: item.display_name, maxOutput: item.max_tokens ?? undefined });
        }
        return models;
      } catch (error) { throw explain(error); }
    },
    async chat({ system, messages, signal, onText }) {
      try {
        const stream = client.messages.stream(
          { model, max_tokens: Math.min(maxOutput ?? defaultMaxOutput, maxOutputCap), ...(system ? { system } : {}), messages },
          { signal },
        );
        stream.on('text', onText);
        const message = await stream.finalMessage();
        const usage = message.usage;
        return {
          text: message.content.map(block => block.type === 'text' ? block.text : '').join(''),
          outcome: message.stop_reason === 'refusal' ? 'refused' : message.stop_reason === 'end_turn' ? 'complete' : 'cut-short',
          model: message.model,
          inputTokens: usage.input_tokens + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
          outputTokens: usage.output_tokens,
        };
      } catch (error) { throw explain(error); }
    },
  };
}

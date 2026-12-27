/** Chat Completions over fetch: OpenAI itself, and any server that speaks the same protocol. */
import { explainFailure, isAbort, ModelError } from './errors';
import { createEventParser } from './sse';
import type { Connection, Provider } from './types';

/** Models OpenAI lists that cannot hold a text conversation. */
const notChat = /embedding|whisper|tts|dall-e|moderation|image|audio|realtime|transcribe|sora|babbage|davinci|instruct/i;
/** The same for Gemini, whose list also names each model `models/…`. */
const notGeminiChat = /embedding|imagen|image|veo|lyria|tts|audio|live|aqa/i;
const names = { openai: 'OpenAI', openrouter: 'OpenRouter', gemini: 'Gemini' };

const record = (value: unknown) => (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;

function errorDetail(body: string) {
  try {
    const parsed = JSON.parse(body);
    const error = record(Array.isArray(parsed) ? record(parsed[0]).error : record(parsed).error);
    return [error.message, error.code].filter(part => typeof part === 'string').join(' ') || String(record(parsed).message ?? '');
  } catch { return ''; }
}

export function openaiCompatible({ provider, baseUrl, key, model }: Connection): Provider {
  const name = provider in names ? names[provider as keyof typeof names] : new URL(baseUrl).host;

  async function send(path: string, init: RequestInit) {
    let response: Response;
    try {
      response = await fetch(baseUrl + path, {
        ...init,
        headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(key ? { Authorization: `Bearer ${key}` } : {}) },
        // The key belongs to this address only: no cookies along with it, and no following it elsewhere.
        credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
      });
    } catch (error) {
      if (isAbort(error)) throw error;
      throw explainFailure(name, undefined);
    }
    if (!response.ok) throw explainFailure(name, response.status, errorDetail(await response.text().catch(() => '')));
    return response;
  }

  return {
    async listModels(signal) {
      const body = record(await (await send('/models', { signal })).json().catch(() => null));
      const ids = (Array.isArray(body.data) ? body.data : []).map(item => record(item).id).filter((id): id is string => typeof id === 'string')
        .map(id => provider === 'gemini' ? id.replace(/^models\//, '') : id);
      const skip = provider === 'openai' ? notChat : provider === 'gemini' ? notGeminiChat : null;
      return ids.filter(id => !skip?.test(id)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map(id => ({ id, label: id }));
    },
    async chat({ system, messages, signal, onText }) {
      const response = await send('/chat/completions', {
        method: 'POST', signal,
        body: JSON.stringify({
          model, stream: true,
          // Some compatible servers reject options they do not know, so ask only OpenAI for token counts.
          ...(provider === 'openai' ? { stream_options: { include_usage: true } } : {}),
          messages: [...(system ? [{ role: 'system', content: system }] : []), ...messages],
        }),
      });
      let text = '';
      let refusal = false;
      let finish: unknown;
      let served = model;
      let usage: Record<string, unknown> = {};
      const parser = createEventParser(data => {
        if (data === '[DONE]') return;
        let event: Record<string, unknown>;
        try { event = record(JSON.parse(data)); } catch { return; }
        if (event.error) throw new ModelError(`${name} stopped the reply: ${String(record(event.error).message ?? 'unknown error')}`);
        if (typeof event.model === 'string') served = event.model;
        if (event.usage) usage = record(event.usage);
        const choice = record(Array.isArray(event.choices) ? event.choices[0] : undefined);
        const delta = record(choice.delta);
        if (typeof delta.content === 'string' && delta.content) {
          text += delta.content;
          onText(delta.content);
        }
        if (delta.refusal) refusal = true;
        finish = choice.finish_reason ?? finish;
      });
      const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          parser.push(value);
        }
        parser.end();
      } catch (error) {
        void reader.cancel().catch(() => {});
        if (isAbort(error) || error instanceof ModelError) throw error;
        throw new ModelError(`The connection to ${name} dropped before the reply was finished. Try again.`);
      }
      const count = (value: unknown) => typeof value === 'number' ? value : undefined;
      return {
        text, model: served,
        // No finish reason means the stream ended early, so the text may be missing its end.
        outcome: refusal || finish === 'content_filter' ? 'refused' : finish === 'stop' ? 'complete' : 'cut-short',
        inputTokens: count(usage.prompt_tokens), outputTokens: count(usage.completion_tokens),
      };
    },
  };
}

/** Where the user's model connection, including its API key, is kept: this tab by default, this browser if they ask. */
import { clearPrivate, readPrivate, storageKeys, writePrivate } from '../storage';
import type { Connection } from './types';

const fixedAddresses = { anthropic: 'https://api.anthropic.com', openai: 'https://api.openai.com/v1' };

/** A usable base address, or the reason it is not. Keys may only travel over HTTPS, or to this computer. */
export function parseBaseUrl(text: string): { url: string } | { problem: string } {
  let url: URL;
  try { url = new URL(text.trim()); } catch { return { problem: 'Enter a full address, such as https://openrouter.ai/api/v1.' }; }
  const local = /^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/.test(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return { problem: 'Use an https:// address. http:// works only for a server on this computer.' };
  if (url.username || url.password) return { problem: 'Put the key in the key field, not in the address.' };
  return { url: url.origin + url.pathname.replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/, '') };
}

export function loadConnection(): { connection: Connection; remembered: boolean } | null {
  const stored = readPrivate(storageKeys.modelConnection);
  if (!stored) return null;
  try {
    const { provider, baseUrl, key, model, maxOutput } = JSON.parse(stored.value) as Record<string, unknown>;
    if (typeof baseUrl !== 'string' || typeof key !== 'string' || typeof model !== 'string' || !model) return null;
    if (provider === 'custom') {
      const parsed = parseBaseUrl(baseUrl);
      if (!('url' in parsed) || parsed.url !== baseUrl) return null;
    } else if ((provider !== 'anthropic' && provider !== 'openai') || baseUrl !== fixedAddresses[provider]) return null;
    return { connection: { provider, baseUrl, key, model, ...(typeof maxOutput === 'number' ? { maxOutput } : {}) }, remembered: stored.remembered };
  } catch { return null; }
}

/** False when the browser refused to store it; the connection still works until the page is closed. */
export const saveConnection = (connection: Connection, remember: boolean) => writePrivate(storageKeys.modelConnection, JSON.stringify(connection), remember);
export const forgetConnection = () => clearPrivate(storageKeys.modelConnection);

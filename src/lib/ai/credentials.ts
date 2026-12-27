/**
 * Rules for addresses and keys. Keys live in memory only (see useModelConnection): any script on this origin can
 * read browser storage, and encrypting a key there would not help, since the page would hold the means to decrypt it.
 */
import { readStored, removeStored, storageKeys, writeStored } from '../storage';
import { providers } from './providers';
import type { Connection } from './types';

/** What is remembered between visits: everything needed to reconnect quickly, except the key. */
export type ModelChoice = Pick<Connection, 'provider' | 'baseUrl' | 'model'>;

/** Hosts the page's content security policy (vite.config.ts) allows over plain HTTP. */
const isLocalHost = (hostname: string) => /^(localhost|.+\.localhost|127\.0\.0\.1)$/.test(hostname);
export const isLocalAddress = (baseUrl: string) => isLocalHost(new URL(baseUrl).hostname);

/** A usable base address, or the reason it is not. Keys may only travel over HTTPS, or to this computer. */
export function parseBaseUrl(text: string): { url: string } | { problem: string } {
  let url: URL;
  try { url = new URL(text.trim()); } catch { return { problem: 'Enter a full address, such as https://example.com/v1.' }; }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalHost(url.hostname))) return { problem: 'Use an https:// address. http:// works only for localhost and 127.0.0.1.' };
  if (url.username || url.password) return { problem: 'Put the key in the key field, not in the address.' };
  return { url: url.origin + url.pathname.replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/, '') };
}

/** Why a pasted key should not be used here, or null. Admin keys control a whole organization and cannot chat anyway. */
export function keyProblem(key: string): string | null {
  return /^sk-(ant-)?admin/i.test(key.trim()) ? 'This is an admin key, which can control your whole organization. Never paste it into a website. Create an ordinary API key instead.' : null;
}

/** Earlier versions could save a key in this browser. Remove it. */
export const removeSavedKeys = () => removeStored(storageKeys.modelConnection);

export function loadChoice(): ModelChoice | null {
  try {
    const { provider, baseUrl, model } = JSON.parse(readStored(storageKeys.modelChoice) || 'null') as Record<string, unknown>;
    if (typeof provider !== 'string' || !Object.hasOwn(providers, provider) || typeof baseUrl !== 'string' || typeof model !== 'string' || !model) return null;
    const id = provider as Connection['provider'];
    if (id === 'custom') {
      const parsed = parseBaseUrl(baseUrl);
      if (!('url' in parsed) || parsed.url !== baseUrl) return null;
    } else if (baseUrl !== providers[id].baseUrl) return null;
    return { provider: id, baseUrl, model };
  } catch { return null; }
}

/** Fields are named one by one so that a key can never slip in. */
export const saveChoice = ({ provider, baseUrl, model }: ModelChoice) => writeStored(storageKeys.modelChoice, JSON.stringify({ provider, baseUrl, model }));
export const forgetChoice = () => removeStored(storageKeys.modelChoice);

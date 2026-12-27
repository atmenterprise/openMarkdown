/**
 * Sign in with OpenRouter (OAuth with PKCE): the user approves in a popup and we receive a key made for this app,
 * with a spending limit and an expiry they can see. Nobody pastes a key.
 * https://openrouter.ai/docs/guides/overview/auth/oauth
 */
import { explainFailure, isAbort, ModelError } from './errors';

const callbackMarker = 'openrouter-sign-in';
const channelName = 'openmarkdown-sign-in';
/** OpenRouter's codes stop working after ten minutes. */
const patience = 10 * 60_000;

/** What the popup reports back. No code means the user declined. */
export type SignInMessage = { code: string | null; state: string | null };

const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const secret = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

export const createChallenge = async (verifier: string) => base64Url(await sha256(verifier));

export function authorizeUrl(page: string, challenge: string, state: string) {
  const callback = new URL(page);
  callback.search = `?${callbackMarker}=1`;
  callback.hash = '';
  return `https://openrouter.ai/auth?${new URLSearchParams({
    callback_url: callback.href, code_challenge: challenge, code_challenge_method: 'S256', state,
    // Suggestions the user can change on OpenRouter's page. The key is forgotten on reload, so it need not live long.
    key_label: 'openMarkdown', limit: '5', expiration: '1-day',
  })}`;
}

/** The answer in the popup's address, or null when this page is not the popup. */
export function readCallback(search: string): SignInMessage | null {
  const query = new URLSearchParams(search);
  return query.has(callbackMarker) ? { code: query.get('code'), state: query.get('state') } : null;
}

export function reportCallback(message: SignInMessage) {
  const channel = new BroadcastChannel(channelName);
  channel.postMessage(message);
  channel.close();
}

/** Where the user can see, limit or delete the key. OpenRouter finds it by its hash. */
export async function keyPage(key: string) {
  return `https://openrouter.ai/keys/${Array.from(await sha256(key), byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

async function exchange(code: string, verifier: string, signal: AbortSignal) {
  let response: Response;
  try {
    response = await fetch('https://openrouter.ai/api/v1/auth/keys', {
      method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
    });
  } catch (error) {
    if (isAbort(error)) throw error;
    throw explainFailure('OpenRouter', undefined);
  }
  if (!response.ok) throw new ModelError(`OpenRouter could not finish the sign-in (error ${response.status}). Try again.`, response.status);
  const { key } = await response.json().catch(() => ({})) as { key?: unknown };
  if (typeof key !== 'string' || !key) throw new ModelError('OpenRouter did not return a key. Try again.');
  return key;
}

/** Resolves with the new key. Call directly from a click, or the browser blocks the popup. */
export async function signInToOpenRouter(signal: AbortSignal): Promise<string> {
  const popup = window.open('', '_blank', 'popup,width=560,height=760');
  if (!popup) throw new ModelError('The sign-in window was blocked. Allow pop-ups for this site, then try again.');
  // OpenRouter's page has no business reaching back into this one. The price: we cannot close it there after a
  // cancel. An approval given later is harmless, since the verifier is gone and the code is useless without it.
  popup.opener = null;
  const verifier = secret();
  const state = secret();
  const channel = new BroadcastChannel(channelName);
  try {
    const answer = new Promise<string>((resolve, reject) => {
      channel.onmessage = ({ data }: MessageEvent<SignInMessage>) => {
        if (!data?.code) reject(new ModelError('The sign-in was not approved. Nothing was connected.'));
        // An answer with another state belongs to another tab, or was forged. Keep waiting for ours.
        else if (data.state === state) resolve(data.code);
      };
      const stop = () => reject(new DOMException('Stopped', 'AbortError'));
      if (signal.aborted) stop();
      signal.addEventListener('abort', stop, { once: true });
      setTimeout(() => reject(new ModelError('The sign-in took too long. Try again.')), patience);
    });
    // Handled below; this only keeps an early rejection from being reported as unhandled.
    answer.catch(() => {});
    popup.location.href = authorizeUrl(window.location.href, await createChallenge(verifier), state);
    return await exchange(await answer, verifier, signal);
  } finally {
    channel.close();
    popup.close();
  }
}

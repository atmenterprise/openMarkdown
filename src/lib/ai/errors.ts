/** A failure in words the user can act on. `status` is the HTTP status, or undefined when no response could be read. */
export class ModelError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ModelError';
    this.status = status;
  }
}

export const isAbort = (error: unknown) => error instanceof Error && /^(AbortError|APIUserAbortError)$/.test(error.name);

export function explainFailure(provider: string, status: number | undefined, detail = ''): ModelError {
  const said = detail.trim() ? ` ${provider} said: “${detail.trim().slice(0, 300)}”` : '';
  const message = (() => {
    if (status === undefined) return `Could not reach ${provider}. Check your connection. If this is your own server, it must allow requests from ${globalThis.location?.origin ?? 'this site'}.`;
    if (/credit balance|insufficient_quota/i.test(detail) || status === 402) return `Your ${provider} account has no credit left. Add credit with ${provider}, then try again.`;
    // Gemini answers 400 to a wrong key.
    if (status === 401 || (status === 400 && /valid API key|API key not valid/i.test(detail))) return `${provider} did not accept the API key. Check it and connect again.`;
    if (status === 403) return `This API key may not use that model or feature.${said}`;
    if (status === 404) return `${provider} does not know that model or address. Choose another model.${said}`;
    if (status === 413) return 'The text is too long for this request. Send a shorter document or fewer files.';
    if (status === 429) return `${provider} is limiting requests for this key. Wait a moment, then try again.`;
    if (status >= 500) return `${provider} is having trouble right now (error ${status}). Try again shortly.`;
    return `${provider} could not handle the request (error ${status}).${said}`;
  })();
  return new ModelError(message, status);
}

import { useEffect } from 'react';
import { reportCallback } from '../lib/ai/openrouterSignIn';
import type { SignInMessage } from '../lib/ai/openrouterSignIn';

/** What the sign-in popup shows when OpenRouter sends it back. It passes the answer to the editor and closes. */
export default function SignInCallbackView({ message }: { message: SignInMessage }) {
  useEffect(() => {
    // Keep the one-time code out of the history.
    history.replaceState(null, '', window.location.pathname);
    reportCallback(message);
    window.close();
  }, [message]);
  return <main className="grid min-h-dvh place-items-center bg-bg p-6 text-center text-sm text-muted">
    <p role="status">{message.code ? 'Almost done.' : 'The sign-in was not approved.'} Close this window and go back to openMarkdown.</p>
  </main>;
}

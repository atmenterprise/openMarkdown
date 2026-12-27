import { useEffect, useState } from 'react';
import { readCallback } from './lib/ai/openrouterSignIn';
import { isShareLink } from './lib/shareLink';
import { localFilesHash } from './lib/siteRoutes';
import LocalFilesView from './views/LocalFilesView';
import SharedDocumentView from './views/SharedDocumentView';
import SignInCallbackView from './views/SignInCallbackView';
import Workspace from './views/Workspace';

/** Hash-based router: the app is a static site, so every route lives in `location.hash`. Only the sign-in popup, whose address OpenRouter completes, uses the query. */
export default function App() {
  const [callback] = useState(() => readCallback(window.location.search));
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const updateHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', updateHash);
    return () => window.removeEventListener('hashchange', updateHash);
  }, []);
  if (callback) return <SignInCallbackView message={callback}/>;
  if (hash === localFilesHash) return <LocalFilesView/>;
  return isShareLink(hash) ? <SharedDocumentView key={hash} hash={hash}/> : <Workspace/>;
}

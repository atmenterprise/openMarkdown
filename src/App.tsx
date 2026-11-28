import { useEffect, useState } from 'react';
import { isShareLink } from './lib/shareLink';
import { localFilesHash } from './lib/siteRoutes';
import LocalFilesView from './views/LocalFilesView';
import SharedDocumentView from './views/SharedDocumentView';
import Workspace from './views/Workspace';

/** Hash-based router: the app is a static site, so every route lives in `location.hash`. */
export default function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const updateHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', updateHash);
    return () => window.removeEventListener('hashchange', updateHash);
  }, []);
  if (hash === localFilesHash) return <LocalFilesView/>;
  return isShareLink(hash) ? <SharedDocumentView key={hash} hash={hash}/> : <Workspace/>;
}

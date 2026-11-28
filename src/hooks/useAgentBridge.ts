import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { connectAgentBridge, launchPort, parseBridgePort } from '../lib/agentBridge';
import type { BridgeHandler, BridgeStatus } from '../lib/agentBridge';
import { readStored, storageKeys, writeStored } from '../lib/storage';

/** A `#mcp=PORT` fragment (added by openmarkdown-mcp when it launches the app) opts in; it is then removed from the URL. */
function takeLaunchPort() {
  const launched = launchPort(window.location.hash);
  if (!launched) return null;
  writeStored(storageKeys.agentBridge, String(launched));
  history.replaceState(null, '', window.location.pathname + window.location.search);
  return launched;
}

/** The port to use, or null when the user has not opted in. */
const initialPort = () => takeLaunchPort() ?? parseBridgePort(readStored(storageKeys.agentBridge));

/** Keep a connection to openmarkdown-mcp while the user has it turned on; `handlers` may change on every render. */
export function useAgentBridge(handlers: Record<string, BridgeHandler>) {
  const [port, setPort] = useState(initialPort);
  const [status, setStatus] = useState<BridgeStatus>('off');
  const latest = useRef(handlers);
  useLayoutEffect(() => { latest.current = handlers; });

  // The fragment can also change without a reload (same-document navigation to #mcp=PORT).
  useEffect(() => {
    const onHashChange = () => {
      const launched = takeLaunchPort();
      if (launched) setPort(launched);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!port) return;
    return connectAgentBridge({
      port,
      onStatus: setStatus,
      handle: (method, params) => {
        const handler = Object.hasOwn(latest.current, method) ? latest.current[method] : undefined;
        if (!handler) throw new Error(`openMarkdown does not support "${method}". Update the openMarkdown tab or openmarkdown-mcp.`);
        return handler(params);
      },
    });
  }, [port]);

  return {
    port,
    status,
    enable(next: number) {
      writeStored(storageKeys.agentBridge, String(next));
      setPort(next);
    },
    disable() {
      writeStored(storageKeys.agentBridge, '');
      setPort(null);
    },
  };
}

/**
 * WebSocket client for the local openmarkdown-mcp bridge, which lets coding agents (Claude Code,
 * Codex CLI, Cursor…) read and edit the open document. Only runs after the user opts in: a failed
 * WebSocket always logs a console error and may trigger a local-network permission prompt, so
 * ordinary visitors must never attempt a connection.
 *
 * Keep the message shapes in sync with packages/openmarkdown-mcp/src/protocol.ts.
 */

export const protocolVersion = 1;
export const defaultBridgePort = 45678;
/** Retry delays after a failed or dropped connection; the last one repeats. */
export const reconnectDelays = [2000, 5000, 15_000, 30_000];

export type BridgeStatus = 'off' | 'connecting' | 'connected' | 'outdated';
export type BridgeHandler = (params: unknown) => unknown;

type Request = { type: 'request'; id: string; method: string; params?: unknown };

export function parseBridgePort(value: string | null | undefined) {
  const port = Number(value);
  return Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : null;
}

/** Port requested by a window that openmarkdown-mcp launched (`#mcp=45678`). */
export function launchPort(hash: string) {
  return parseBridgePort(/^#mcp=(\d+)$/.exec(hash)?.[1]);
}

type Options = {
  port: number;
  handle: (method: string, params: unknown) => unknown;
  onStatus: (status: BridgeStatus) => void;
};

/** Connect and keep reconnecting with backoff until the returned function is called. */
export function connectAgentBridge({ port, handle, onStatus }: Options) {
  let socket: WebSocket | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let attempt = 0;
  let stopped = false;

  const state = () => ({ focused: document.hasFocus(), visible: document.visibilityState === 'visible' });
  const send = (message: object) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  };
  const reportFocus = () => send({ type: 'focus', ...state() });

  async function answer(request: Request) {
    try {
      const result = await handle(request.method, request.params);
      send({ type: 'response', id: request.id, result: result ?? null });
    } catch (error) {
      const message = typeof (error as { message?: unknown })?.message === 'string' ? (error as { message: string }).message : String(error);
      send({ type: 'response', id: request.id, error: { message } });
    }
  }

  function connect() {
    if (stopped) return;
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    socket = ws;
    ws.onopen = () => {
      attempt = 0;
      send({ type: 'hello', protocol: protocolVersion, ...state() });
      onStatus('connected');
    };
    ws.onmessage = event => {
      let message: Partial<Request> | null = null;
      try { message = JSON.parse(String(event.data)); } catch { return; }
      if (message?.type === 'request' && typeof message.id === 'string' && typeof message.method === 'string') void answer(message as Request);
    };
    ws.onclose = event => {
      if (socket !== ws || stopped) return;
      socket = undefined;
      // 4000: the bridge speaks a different protocol version. Retrying cannot help until it is updated.
      if (event.code === 4000) { onStatus('outdated'); return; }
      onStatus('connecting');
      timer = setTimeout(connect, reconnectDelays[Math.min(attempt++, reconnectDelays.length - 1)]);
    };
  }

  window.addEventListener('focus', reportFocus);
  window.addEventListener('blur', reportFocus);
  document.addEventListener('visibilitychange', reportFocus);
  onStatus('connecting');
  connect();

  return () => {
    stopped = true;
    clearTimeout(timer);
    socket?.close();
    socket = undefined;
    window.removeEventListener('focus', reportFocus);
    window.removeEventListener('blur', reportFocus);
    document.removeEventListener('visibilitychange', reportFocus);
    onStatus('off');
  };
}

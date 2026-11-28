import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import type { RawData } from 'ws';
import { allowedOrigins, isAllowedHost, isAllowedOrigin, relayRole, relayRoleHeader } from './origin.js';
import { protocolVersion } from './protocol.js';
import type { BrowserMethod, BrowserMethods, RequestMessage, ResponseMessage } from './protocol.js';

export const defaultPort = 45678;
export const requestTimeoutMs = 5000;
const host = '127.0.0.1';
const maxPayload = 8 * 1024 * 1024;
const heartbeatMs = 15_000;
const retryMs = 2000;

/** An error whose message is written for the agent (and the person reading its transcript). */
export class BridgeError extends Error {}

type Tab = { socket: WebSocket; connectedAt: number; lastFocusAt: number; visible: boolean; ready: boolean; alive: boolean };
type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: NodeJS.Timeout; socket: WebSocket };
type BridgeStatus = { mode: Bridge['mode']; port: number; tabs: number };
type LocalMethods = {
  'bridge.status': { params: undefined; result: BridgeStatus };
  'bridge.waitForTab': { params: { timeoutMs: number }; result: boolean };
};
type Methods = BrowserMethods & LocalMethods;
type Method = keyof Methods;

export type BridgeOptions = {
  port?: number;
  allowedOrigins?: string[];
  requestTimeoutMs?: number;
  log?: (message: string) => void;
};

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Local WebSocket bridge between MCP tool handlers and openMarkdown tabs.
 *
 * The first process to bind the port becomes the hub that tabs connect to. A second process
 * (another agent session) finds the port busy, connects to the hub as a relay and forwards its
 * calls through it. If the hub exits, relays race to take the port over, and tabs reconnect.
 */
export class Bridge {
  mode: 'starting' | 'hub' | 'relay' | 'stopped' = 'starting';
  readonly port: number;
  private readonly origins: string[];
  private readonly timeoutMs: number;
  private readonly log: (message: string) => void;
  private server?: Server;
  private wss?: WebSocketServer;
  private heartbeat?: NodeJS.Timeout;
  private relay?: WebSocket;
  private readonly tabs = new Set<Tab>();
  private readonly pending = new Map<string, Pending>();
  private readonly tabWaiters = new Set<() => void>();
  private unavailable = 'The openMarkdown bridge is still starting. Try again in a moment.';
  private establishing?: Promise<void>;

  constructor(options: BridgeOptions = {}) {
    this.port = options.port ?? defaultPort;
    this.origins = options.allowedOrigins ?? allowedOrigins();
    this.timeoutMs = options.requestTimeoutMs ?? requestTimeoutMs;
    this.log = options.log ?? (() => {});
  }

  /** Become the hub or a relay. Never rejects because the port is busy: it keeps retrying in the background. */
  start() {
    this.establishing ??= this.establish().finally(() => { this.establishing = undefined; });
    return this.establishing;
  }

  async stop() {
    this.mode = 'stopped';
    clearInterval(this.heartbeat);
    this.rejectAll(new BridgeError('The openMarkdown bridge stopped.'));
    this.relay?.close();
    // Close every tab and relay connection, or server.close() would wait for them indefinitely.
    for (const client of this.wss?.clients ?? []) client.terminate();
    this.tabs.clear();
    this.wss?.close();
    await new Promise<void>(resolve => this.server ? this.server.close(() => resolve()) : resolve());
    this.server = undefined;
  }

  async call<M extends Method>(method: M, params?: Methods[M]['params'], timeoutMs = this.timeoutMs): Promise<Methods[M]['result']> {
    if (this.mode === 'hub') return this.callLocal(method, params, timeoutMs);
    if (this.mode === 'relay' && this.relay) return this.callRelay(method, params, timeoutMs) as Promise<Methods[M]['result']>;
    if (this.mode === 'stopped') throw new BridgeError('The openMarkdown bridge has stopped.');
    void this.start();
    throw new BridgeError(this.unavailable);
  }

  status() {
    return this.call('bridge.status');
  }

  /** Resolve true once a tab is connected, false after `timeoutMs`. */
  waitForTab(timeoutMs: number) {
    return this.call('bridge.waitForTab', { timeoutMs }, timeoutMs + 1000);
  }

  // ── Establishing the hub or relay ─────────────────────────────────────────

  private async establish() {
    while (this.mode === 'starting') {
      try {
        await this.listen();
        this.mode = 'hub';
        this.log(`Listening for openMarkdown on ws://${host}:${this.port}`);
        return;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') {
          this.unavailable = `The openMarkdown bridge could not listen on ${host}:${this.port}: ${(error as Error).message}`;
          this.log(this.unavailable);
          await sleep(retryMs);
          continue;
        }
      }
      try {
        await this.connectRelay();
        this.mode = 'relay';
        this.log(`Port ${this.port} is owned by another openmarkdown-mcp process; relaying through it.`);
        return;
      } catch {
        this.unavailable = `Port ${this.port} is in use by a program that is not openmarkdown-mcp. `
          + 'Set OPENMARKDOWN_MCP_PORT to a free port and enter the same port in openMarkdown (footer → Agent bridge).';
        await sleep(retryMs);
      }
    }
  }

  private listen() {
    return new Promise<void>((resolve, reject) => {
      const server = createServer((_request, response) => {
        response.writeHead(426, { 'content-type': 'text/plain' }).end('openmarkdown-mcp: WebSocket connections only.\n');
      });
      const wss = new WebSocketServer({ noServer: true, maxPayload });
      server.on('upgrade', (request, socket, head) => this.upgrade(wss, request, socket, head));
      server.once('error', reject);
      server.listen(this.port, host, () => {
        server.off('error', reject);
        server.on('error', error => this.log(`Bridge server error: ${error.message}`));
        this.server = server;
        this.wss = wss;
        this.heartbeat = setInterval(() => this.ping(), heartbeatMs).unref();
        resolve();
      });
    });
  }

  private upgrade(wss: WebSocketServer, request: IncomingMessage, socket: Duplex, head: Buffer) {
    const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    if (!isAllowedHost(request.headers.host, this.port)) return refuse('403 Forbidden');
    const origin = request.headers.origin;
    if (origin === undefined && request.headers[relayRoleHeader] === relayRole) {
      return wss.handleUpgrade(request, socket, head, ws => this.acceptRelay(ws));
    }
    if (!isAllowedOrigin(origin, this.origins)) {
      this.log(`Refused a connection from origin ${origin ?? '(none)'}`);
      return refuse('403 Forbidden');
    }
    wss.handleUpgrade(request, socket, head, ws => this.acceptTab(ws));
  }

  private connectRelay() {
    return new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`ws://${host}:${this.port}`, { headers: { [relayRoleHeader]: relayRole }, maxPayload, handshakeTimeout: retryMs });
      const fail = (error: Error) => {
        ws.terminate(); // release the socket: this runs every retry while another program holds the port
        reject(error);
      };
      ws.on('error', fail);
      ws.once('open', () => {
        ws.off('error', fail);
        ws.on('error', () => {});
        this.relay = ws;
        resolve();
      });
      ws.on('message', data => this.settle(parse(data)));
      ws.on('close', () => {
        if (this.relay !== ws) return;
        this.relay = undefined;
        this.rejectAll(new BridgeError('The openmarkdown-mcp process this session relayed through has exited. Try again in a few seconds.'), ws);
        if (this.mode === 'relay') {
          this.mode = 'starting';
          this.unavailable = 'The openMarkdown bridge is reconnecting. Try again in a few seconds.';
          void this.start();
        }
      });
    });
  }

  // ── Hub: tabs and relays ──────────────────────────────────────────────────

  private acceptTab(socket: WebSocket) {
    const tab: Tab = { socket, connectedAt: Date.now(), lastFocusAt: 0, visible: false, ready: false, alive: true };
    this.tabs.add(tab);
    socket.on('pong', () => { tab.alive = true; });
    socket.on('error', () => {});
    socket.on('message', data => {
      const message = parse(data);
      if (message?.type === 'hello') {
        if (message.protocol !== protocolVersion) {
          socket.close(4000, `Protocol ${protocolVersion} required`);
          return;
        }
        tab.ready = true;
        this.noteFocus(tab, message);
        for (const notify of this.tabWaiters) notify();
      } else if (message?.type === 'focus') {
        this.noteFocus(tab, message);
      } else if (message?.type === 'response') {
        this.settle(message);
      }
    });
    socket.on('close', () => {
      this.tabs.delete(tab);
      this.rejectAll(new BridgeError('The openMarkdown tab closed before it answered.'), socket);
    });
  }

  private noteFocus(tab: Tab, state: { focused?: unknown; visible?: unknown }) {
    tab.visible = state.visible === true;
    if (state.focused === true) tab.lastFocusAt = Date.now();
  }

  private acceptRelay(socket: WebSocket) {
    socket.on('error', () => {});
    socket.on('message', async data => {
      const message = parse(data);
      if (message?.type !== 'request' || typeof message.id !== 'string') return;
      const reply = (body: Omit<ResponseMessage, 'type' | 'id'>) => {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'response', id: message.id, ...body }));
      };
      try {
        const timeout = typeof message.timeoutMs === 'number' ? Math.min(message.timeoutMs, 120_000) : this.timeoutMs;
        reply({ result: await this.callLocal(message.method as Method, message.params as never, timeout) });
      } catch (error) {
        reply({ error: { message: (error as Error).message } });
      }
    });
  }

  /** The tab the user touched last: most recent focus, then visible, then newest connection. */
  activeTab() {
    let best: Tab | undefined;
    for (const tab of this.tabs) {
      if (!tab.ready || tab.socket.readyState !== WebSocket.OPEN) continue;
      if (!best || tab.lastFocusAt > best.lastFocusAt
        || (tab.lastFocusAt === best.lastFocusAt && (Number(tab.visible) > Number(best.visible)
          || (tab.visible === best.visible && tab.connectedAt > best.connectedAt)))) best = tab;
    }
    return best;
  }

  private readyTabs() {
    return Array.from(this.tabs).filter(tab => tab.ready).length;
  }

  private async callLocal<M extends Method>(method: M, params: Methods[M]['params'], timeoutMs: number): Promise<Methods[M]['result']> {
    if (method === 'bridge.status') return { mode: this.mode, port: this.port, tabs: this.readyTabs() } as Methods[M]['result'];
    if (method === 'bridge.waitForTab') {
      const wait = (params as LocalMethods['bridge.waitForTab']['params']).timeoutMs;
      return this.waitForReadyTab(Math.min(wait, timeoutMs)) as Promise<Methods[M]['result']>;
    }
    const tab = this.activeTab();
    if (!tab) throw new BridgeError(noTabMessage(this.port));
    return this.send(tab.socket, { method: method as BrowserMethod, params }, timeoutMs,
      `openMarkdown did not answer "${method}" within ${Math.round(timeoutMs / 1000)} seconds. `
      + 'The tab may be in the background and throttled: bring it to the front and try again.') as Promise<Methods[M]['result']>;
  }

  private waitForReadyTab(timeoutMs: number) {
    if (this.readyTabs()) return Promise.resolve(true);
    return new Promise<boolean>(resolve => {
      const done = (value: boolean) => { clearTimeout(timer); this.tabWaiters.delete(notify); resolve(value); };
      const notify = () => done(true);
      const timer = setTimeout(() => done(false), timeoutMs);
      this.tabWaiters.add(notify);
    });
  }

  // ── RPC plumbing ──────────────────────────────────────────────────────────

  private callRelay(method: Method, params: unknown, timeoutMs: number) {
    return this.send(this.relay!, { method, params, timeoutMs }, timeoutMs + 1000,
      'The openmarkdown-mcp process this session relays through did not answer. Try again.');
  }

  private send(socket: WebSocket, body: Omit<RequestMessage, 'type' | 'id'>, timeoutMs: number, timeoutMessage: string) {
    const id = randomUUID();
    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new BridgeError(timeoutMessage));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, socket });
      socket.send(JSON.stringify({ type: 'request', id, ...body } satisfies RequestMessage), error => {
        if (!error || !this.pending.has(id)) return;
        clearTimeout(timer);
        this.pending.delete(id);
        reject(new BridgeError('Could not reach the openMarkdown tab. Try again.'));
      });
    });
  }

  private settle(message: ReturnType<typeof parse>) {
    if (message?.type !== 'response' || typeof message.id !== 'string') return;
    const pending = this.pending.get(message.id);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pending.delete(message.id);
    if ('error' in message && message.error) pending.reject(new BridgeError(String(message.error.message ?? 'openMarkdown reported an error.')));
    else pending.resolve((message as { result?: unknown }).result);
  }

  private rejectAll(error: Error, socket?: WebSocket) {
    for (const [id, pending] of this.pending) {
      if (socket && pending.socket !== socket) continue;
      clearTimeout(pending.timer);
      this.pending.delete(id);
      pending.reject(error);
    }
  }

  private ping() {
    for (const tab of this.tabs) {
      if (!tab.alive) { tab.socket.terminate(); continue; }
      tab.alive = false;
      tab.socket.ping();
    }
  }
}

type Incoming = { type?: unknown; id?: unknown; method?: unknown; params?: unknown; timeoutMs?: unknown; protocol?: unknown;
  focused?: unknown; visible?: unknown; result?: unknown; error?: { message?: unknown } };

function parse(data: RawData): Incoming | null {
  try {
    const value = JSON.parse(data.toString());
    return value && typeof value === 'object' ? value as Incoming : null;
  } catch {
    return null;
  }
}

export function noTabMessage(port: number) {
  return 'No openMarkdown editor is connected. Call open_in_editor to launch it, or ask the user to open '
    + 'https://openmarkdown.appsthatmatter.uk in Chrome or Edge and turn on "Agent bridge" in the footer '
    + `(port ${port}).`;
}

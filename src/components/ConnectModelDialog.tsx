import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpRight, ChevronRight, CircleCheck, KeyRound, LogIn, Monitor, TriangleAlert } from 'lucide-react';
import Button from './ui/Button';
import { Dialog, DialogContent } from './ui/Dialog';
import { fieldClass } from './ui/field';
import { cn } from '../lib/cn';
import { isLocalAddress, keyProblem, parseBaseUrl } from '../lib/ai/credentials';
import { isAbort } from '../lib/ai/errors';
import { keyPage, signInToOpenRouter } from '../lib/ai/openrouterSignIn';
import { openProvider, providerName, providers } from '../lib/ai/providers';
import type { FormEvent } from 'react';
import type { ModelChoice } from '../lib/ai/credentials';
import type { Connection, ModelInfo, ProviderId } from '../lib/ai/types';

type Props = {
  connection: Connection | null;
  /** Provider and model used last time; never includes a key. */
  choice: ModelChoice | null;
  onConnect: (connection: Connection) => void;
  onDisconnect: () => void;
  onClose: () => void;
};
type Target = Pick<Connection, 'provider' | 'baseUrl' | 'key'>;

const localServers = [['Ollama', 'http://localhost:11434/v1'], ['LM Studio', 'http://localhost:1234/v1']] as const;
const pasteProviders = ['anthropic', 'openai', 'gemini', 'custom'] as const satisfies ProviderId[];
const chip = 'flex min-h-9 cursor-pointer items-center justify-center rounded-md border border-border px-2 py-1.5 text-center text-[13px] transition-colors hover:bg-hover has-focus-visible:ring-2 has-focus-visible:ring-ink/30';
const link = 'inline-flex items-center gap-1 underline underline-offset-2 hover:text-ink';

/** Mounted only while open, so a half-typed key never outlives the dialog. */
export default function ConnectModelDialog({ connection, choice, onConnect, onDisconnect, onClose }: Props) {
  const id = useId();
  const lastLocal = choice?.provider === 'custom' && isLocalAddress(choice.baseUrl);
  const [localAddress, setLocalAddress] = useState<string>(lastLocal ? choice.baseUrl : localServers[0][1]);
  const [provider, setProvider] = useState<(typeof pasteProviders)[number]>(choice && choice.provider !== 'openrouter' && !lastLocal ? choice.provider : 'anthropic');
  const [address, setAddress] = useState(choice?.provider === 'custom' && !lastLocal ? choice.baseUrl : '');
  const [key, setKey] = useState('');
  /** Set once the provider has accepted the key; the user then picks a model. */
  const [checked, setChecked] = useState<{ target: Target; models: ModelInfo[] } | null>(null);
  const [model, setModel] = useState('');
  const [changing, setChanging] = useState(!connection);
  const [busy, setBusy] = useState<'sign-in' | 'check' | null>(null);
  const [error, setError] = useState('');
  const [manageUrl, setManageUrl] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (connection?.provider !== 'openrouter') return;
    let current = true;
    void keyPage(connection.key).then(url => { if (current) setManageUrl(url); });
    return () => { current = false; };
  }, [connection]);

  /** Get a key if needed, then ask the provider for its models, which also shows that the key works. */
  const check = async (kind: 'sign-in' | 'check', getTarget: (signal: AbortSignal) => Target | Promise<Target>) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(kind);
    setError('');
    let target: Target | undefined;
    const show = (models: ModelInfo[]) => {
      const accepted = target!;
      const last = connection?.baseUrl === accepted.baseUrl ? connection.model : choice?.baseUrl === accepted.baseUrl ? choice.model : '';
      const find = (wanted: string | undefined) => models.find(item => item.id === wanted)?.id;
      setChecked({ target: accepted, models });
      setModel(find(last) ?? find(providers[accepted.provider].defaultModel) ?? (accepted.provider === 'anthropic' ? models[0]?.id ?? '' : models.length ? '' : last));
      setKey('');
    };
    try {
      target = await getTarget(controller.signal);
      const models = await (await openProvider({ ...target, model: '' })).listModels(controller.signal);
      if (!controller.signal.aborted) show(models);
    } catch (caught) {
      if (controller.signal.aborted || isAbort(caught)) return;
      const status = (caught as { status?: number }).status;
      // Some compatible servers have no model list; the user can still type a model name.
      if (target?.provider === 'custom' && (status === 404 || status === 405)) show([]);
      else setError(caught instanceof Error ? caught.message : 'Could not connect. Try again.');
    }
    if (request.current === controller) setBusy(null);
  };
  const cancel = () => { request.current?.abort(); setBusy(null); };

  const signIn = () => void check('sign-in', async signal => ({ provider: 'openrouter', baseUrl: providers.openrouter.baseUrl, key: await signInToOpenRouter(signal) }));
  const parsedLocal = parseBaseUrl(localAddress);
  const localUrl = 'url' in parsedLocal && isLocalAddress(parsedLocal.url) ? parsedLocal.url : null;
  const parsed = provider === 'custom' ? parseBaseUrl(address) : { url: providers[provider].baseUrl };
  const baseUrl = 'url' in parsed ? parsed.url : null;
  const adminKey = keyProblem(key);

  const useLocal = (event: FormEvent) => {
    event.preventDefault();
    if (localUrl && !busy) void check('check', () => ({ provider: 'custom', baseUrl: localUrl, key: '' }));
  };
  const usePasted = (event: FormEvent) => {
    event.preventDefault();
    if (baseUrl && (key.trim() || provider === 'custom') && !adminKey && !busy) void check('check', () => ({ provider, baseUrl, key: key.trim() }));
  };
  const finish = (event: FormEvent) => {
    event.preventDefault();
    if (!checked || !model.trim()) return;
    const maxOutput = checked.models.find(item => item.id === model.trim())?.maxOutput;
    onConnect({ ...checked.target, model: model.trim(), ...(maxOutput ? { maxOutput } : {}) });
    onClose();
  };

  const problem = error && <p role="alert" className="flex gap-2 rounded-lg border border-warning/30 bg-warning/8 px-3 py-2.5 text-[13px]">
    <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true"/><span className="min-w-0 [overflow-wrap:anywhere]">{error}</span>
  </p>;

  return <Dialog open onOpenChange={next => { if (!next) onClose(); }}>
    <DialogContent title="Connect a model" closeLabel="Close" description="Get writing help, and test your skills and prompts." footer={checked ? <>
      <Button className="mr-auto" onClick={() => { setChecked(null); setChanging(true); }}>Back</Button>
      <Button variant="primary" type="submit" form={id} disabled={!model.trim()}>Use this model</Button>
    </> : <Button onClick={onClose}>Close</Button>}>
      {checked ? <form id={id} className="grid gap-3" onSubmit={finish}>
        <p role="status" className="flex items-center gap-1.5 text-[13px]"><CircleCheck className="size-4 text-success" aria-hidden="true"/>
          Connected to {providerName(checked.target)}. {checked.models.length ? 'Choose a model.' : 'It does not list its models, so type a model name.'}</p>
        <label className="grid gap-1.5 text-[13px] font-medium">Model
          {checked.models.length && checked.models.length <= 60
            ? <select value={model} onChange={event => setModel(event.target.value)} className={cn(fieldClass, 'h-9 font-normal')}>
              {!model && <option value="">Choose a model</option>}
              {checked.models.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            // Aggregators list hundreds of models, so let the user type to find one.
            : <><input value={model} list={`${id}-models`} onChange={event => setModel(event.target.value)} placeholder="Type to search" spellCheck={false} autoComplete="off" className={cn(fieldClass, 'h-9 font-mono font-normal')}/>
              <datalist id={`${id}-models`}>{checked.models.map(item => <option key={item.id} value={item.id}/>)}</datalist></>}
        </label>
        {checked.target.provider === 'anthropic' && model === 'claude-opus-5-6' && <p className="text-xs text-muted">Anthropic keeps requests to this model for 30 days. If your organization uses zero data retention, choose another model, such as Claude Opus 5.5.</p>}
      </form> : <div className="grid gap-4">
        {connection && <section aria-label="Current connection" className="grid gap-2.5 rounded-xl border border-border p-4">
          <p className="flex items-start gap-1.5 text-[13px]"><CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true"/><span className="min-w-0 [overflow-wrap:anywhere]">Using <strong className="font-medium">{connection.model}</strong> through {providerName(connection)}</span></p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy !== null} onClick={() => void check('check', () => connection)}>Change model</Button>
            <Button onClick={() => { onDisconnect(); onClose(); }}>Disconnect and forget key</Button>
          </div>
          {connection.provider === 'openrouter' && manageUrl && <p className="text-xs text-muted">Disconnecting forgets the key here. It stays valid at OpenRouter until it expires. <a href={manageUrl} target="_blank" rel="noreferrer" className={link}>Change or delete it<ArrowUpRight className="size-3" aria-hidden="true"/></a></p>}
        </section>}
        {!changing ? <><button type="button" onClick={() => setChanging(true)} className="cursor-pointer justify-self-start text-[13px] text-muted underline underline-offset-2 hover:text-ink">Connect something else</button>{problem}</> : <>
          <section aria-labelledby={`${id}-sign-in`} className="grid gap-2.5 rounded-xl border border-border p-4">
            <div>
              <h3 id={`${id}-sign-in`} className="font-medium">Sign in with OpenRouter</h3>
              <p className="mt-0.5 text-[13px] text-muted">One account for models from Anthropic, OpenAI, Google and others. No key to copy: you approve a spending limit and an end date on their page. We suggest $5 and one day.</p>
            </div>
            {busy === 'sign-in'
              ? <div className="flex flex-wrap items-center gap-3"><Button onClick={cancel}>Cancel</Button><span role="status" className="text-[13px] text-muted">Continue in the window that opened…</span></div>
              : <Button variant="primary" className="justify-self-start" disabled={busy !== null} onClick={signIn}><LogIn aria-hidden="true"/>Sign in with OpenRouter</Button>}
            <p className="text-xs text-muted">Your text passes through OpenRouter to the company that runs the model you choose.</p>
          </section>

          <form aria-labelledby={`${id}-local`} className="grid gap-2.5 rounded-xl border border-border p-4" onSubmit={useLocal}>
            <div>
              <h3 id={`${id}-local`} className="font-medium">Use a model on this computer</h3>
              <p className="mt-0.5 text-[13px] text-muted">Free and private: your text does not leave your computer.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">{localServers.map(([name, url]) => <Button key={name} aria-pressed={localUrl === url} className={cn('h-7 px-2.5 text-xs', localUrl === url && 'border-ink bg-hover')} onClick={() => setLocalAddress(url)}>{name}</Button>)}</div>
            <div className="flex gap-2">
              <input aria-label="Address of the local server" value={localAddress} spellCheck={false} autoComplete="off" inputMode="url" aria-invalid={!localUrl} aria-describedby={`${id}-local-note`} onChange={event => setLocalAddress(event.target.value)} className={cn(fieldClass, 'h-8 min-w-0 flex-1 font-mono')}/>
              <Button type="submit" disabled={!localUrl || busy !== null}><Monitor aria-hidden="true"/>Connect</Button>
            </div>
            <p id={`${id}-local-note`} className="text-xs text-muted">{localUrl ? <>The server must allow requests from <code className="font-mono">{window.location.origin}</code>.</> : 'Enter an address that starts with http://localhost or http://127.0.0.1.'}</p>
          </form>

          <details className="group rounded-xl border border-border">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-3 text-[13px] font-medium [&::-webkit-details-marker]:hidden"><ChevronRight className="size-4 text-muted transition-transform group-open:rotate-90" aria-hidden="true"/>Advanced: paste an API key</summary>
            <form aria-label="Paste an API key" className="grid gap-3.5 px-4 pb-4" onSubmit={usePasted}>
              <p className="flex gap-2 rounded-lg border border-warning/30 bg-warning/8 px-3 py-2.5 text-[13px]"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true"/>
                <span>Providers advise against using keys in a browser. If you do, make a new key just for this, limited to one workspace or project, with an end date of a few days and a low spending limit.</span></p>
              <fieldset>
                <legend className="sr-only">Provider</legend>
                <div className="grid grid-cols-2 gap-2">
                  {pasteProviders.map(item => <label key={item} className={cn(chip, provider === item && 'border-ink bg-hover font-medium')}>
                    {/* A key belongs to one provider: never carry it over to another address. */}
                    <input type="radio" name="provider" value={item} checked={provider === item} onChange={() => { setProvider(item); setKey(''); setError(''); }} className="sr-only"/>{providers[item].label}
                  </label>)}
                </div>
              </fieldset>
              {provider === 'custom' && <label className="grid gap-1.5 text-[13px] font-medium">Address
                <input value={address} placeholder="https://example.com/v1" spellCheck={false} autoComplete="off" inputMode="url" aria-invalid={Boolean(address && !baseUrl)}
                  onChange={event => {
                    const next = parseBaseUrl(event.target.value);
                    // The key was entered for the previous address, so it must be entered again for a new one.
                    if (!('url' in next) || next.url !== baseUrl) setKey('');
                    setAddress(event.target.value);
                  }} className={cn(fieldClass, 'h-9 font-mono font-normal')}/>
                {address && 'problem' in parsed && <span className="text-xs font-normal text-muted">{parsed.problem}</span>}
              </label>}
              <label className="grid gap-1.5 text-[13px] font-medium">API key
                <input type="password" value={key} placeholder={providers[provider].keyHint} autoComplete="current-password" spellCheck={false} aria-invalid={Boolean(adminKey)} onChange={event => { setKey(event.target.value); setError(''); }} className={cn(fieldClass, 'h-9 font-mono font-normal')}/>
                {adminKey ? <span role="alert" className="text-xs font-normal text-red-600 dark:text-red-400">{adminKey}</span>
                  : providers[provider].keyUrl && <a href={providers[provider].keyUrl} target="_blank" rel="noreferrer" className={cn(link, 'justify-self-start text-xs font-normal text-muted')}>Create a key with {providers[provider].label}<ArrowUpRight className="size-3" aria-hidden="true"/></a>}
              </label>
              {provider === 'gemini' && <p className="text-xs text-muted">With a free Gemini key, Google may use what you send to improve its products, and people may read it. Use a key from a project with billing for anything private.</p>}
              <Button type="submit" className="justify-self-start" disabled={!baseUrl || !(key.trim() || provider === 'custom') || Boolean(adminKey) || busy !== null}><KeyRound aria-hidden="true"/>Check key</Button>
            </form>
          </details>
          {busy === 'check' && <p role="status" className="text-[13px] text-muted">Checking…</p>}
          {problem}
          <p className="text-xs leading-relaxed text-muted">Keys are never saved: reloading or closing this page forgets them. Nothing from your documents is sent until you press a button in Assist or Test. It then goes straight from this browser to the service you chose, never to us, and that service’s terms and prices apply.</p>
        </>}
      </div>}
    </DialogContent>
  </Dialog>;
}

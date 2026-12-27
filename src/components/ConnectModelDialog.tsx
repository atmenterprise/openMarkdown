import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpRight, CircleCheck, KeyRound, TriangleAlert } from 'lucide-react';
import Button from './ui/Button';
import { Dialog, DialogContent } from './ui/Dialog';
import { fieldClass } from './ui/field';
import { cn } from '../lib/cn';
import { parseBaseUrl } from '../lib/ai/credentials';
import { isAbort } from '../lib/ai/errors';
import { openProvider, providerName, providers } from '../lib/ai/providers';
import type { FormEvent } from 'react';
import type { Connection, ModelInfo, ProviderId } from '../lib/ai/types';

type Props = {
  connection: Connection | null;
  remembered: boolean;
  /** Returns false when the browser would not store it. */
  onConnect: (connection: Connection, remember: boolean) => boolean;
  onDisconnect: () => void;
  onClose: () => void;
};

/** Mounted only while open, so a half-typed key never outlives the dialog. */
export default function ConnectModelDialog({ connection, remembered, onConnect, onDisconnect, onClose }: Props) {
  const id = useId();
  const [provider, setProvider] = useState<ProviderId>(connection?.provider ?? 'anthropic');
  const [address, setAddress] = useState(connection?.provider === 'custom' ? connection.baseUrl : '');
  const [key, setKey] = useState(connection?.key ?? '');
  const [model, setModel] = useState(connection?.model ?? '');
  const [remember, setRemember] = useState(remembered);
  /** Null until the key has been checked against the provider. */
  const [models, setModels] = useState<ModelInfo[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const { keyUrl, keyHint, label } = providers[provider];
  const parsed = provider === 'custom' ? parseBaseUrl(address) : { url: providers[provider].baseUrl };
  const baseUrl = 'url' in parsed ? parsed.url : null;
  const ready = Boolean(baseUrl && (key.trim() || provider === 'custom'));

  /** Anything that changes where the key goes, or which key it is, makes the earlier check worthless. */
  const invalidate = () => { request.current?.abort(); setModels(null); setChecking(false); setError(''); };
  const chooseProvider = (next: ProviderId) => {
    invalidate();
    setProvider(next);
    // A key belongs to one provider: never carry it over to another address.
    setKey('');
    setModel('');
  };

  const check = async () => {
    if (!baseUrl) return;
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    setError('');
    try {
      const list = await (await openProvider({ provider, baseUrl, key: key.trim(), model: '' })).listModels(controller.signal);
      if (controller.signal.aborted) return;
      setModels(list);
      const preferred = providers[provider].defaultModel;
      setModel(current => current && list.some(item => item.id === current) ? current : list.find(item => item.id === preferred)?.id ?? (provider === 'anthropic' ? list[0]?.id ?? '' : ''));
    } catch (caught) {
      if (controller.signal.aborted || isAbort(caught)) return;
      const status = (caught as { status?: number }).status;
      // Some compatible servers have no model list; the user can still type a model name.
      if (provider === 'custom' && (status === 404 || status === 405)) setModels([]);
      else setError(caught instanceof Error ? caught.message : 'Could not connect. Try again.');
    }
    setChecking(false);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!models) { if (ready && !checking) void check(); return; }
    if (!baseUrl || !model.trim()) return;
    const chosen = models.find(item => item.id === model.trim());
    onConnect({ provider, baseUrl, key: key.trim(), model: model.trim(), ...(chosen?.maxOutput ? { maxOutput: chosen.maxOutput } : {}) }, remember);
    onClose();
  };

  return <Dialog open onOpenChange={next => { if (!next) onClose(); }}>
    <DialogContent title="Connect a model" closeLabel="Close" description="Use your own API key to get writing help and to test skills and prompts." footer={<>
      {connection && <Button className="mr-auto" onClick={() => { onDisconnect(); onClose(); }}>Disconnect and forget key</Button>}
      <Button onClick={onClose}>Cancel</Button>
      {models
        ? <Button variant="primary" type="submit" form={id} disabled={!model.trim()}>Use this model</Button>
        : <Button variant="primary" type="submit" form={id} disabled={!ready || checking}><KeyRound aria-hidden="true"/>{checking ? 'Checking…' : 'Check key'}</Button>}
    </>}>
      <form id={id} className="grid gap-4" onSubmit={submit}>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Provider</legend>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(providers) as ProviderId[]).map(item => <label key={item}
              className={cn('flex min-h-9 cursor-pointer items-center justify-center rounded-md border border-border px-2 py-1.5 text-center text-[13px] transition-colors hover:bg-hover has-focus-visible:ring-2 has-focus-visible:ring-ink/30', provider === item && 'border-ink bg-hover font-medium')}>
              <input type="radio" name="provider" value={item} checked={provider === item} onChange={() => chooseProvider(item)} className="sr-only"/>{providers[item].label}
            </label>)}
          </div>
        </fieldset>

        {provider === 'custom' && <label className="grid gap-1.5 text-[13px] font-medium">Address
          <input value={address} placeholder="https://openrouter.ai/api/v1" spellCheck={false} autoComplete="off" inputMode="url" aria-invalid={Boolean(address && !baseUrl)} aria-describedby={`${id}-address`}
            onChange={event => {
              const next = parseBaseUrl(event.target.value);
              // The key was entered for the previous address, so it must be entered again for a new one.
              if (key && (!('url' in next) || next.url !== baseUrl)) setKey('');
              setAddress(event.target.value);
              invalidate();
            }} className={cn(fieldClass, 'h-9 font-mono font-normal')}/>
          <span id={`${id}-address`} className="text-xs font-normal text-muted">
            {address && 'problem' in parsed ? parsed.problem : <>Works with OpenRouter, Gemini, Ollama, LM Studio and others. A server on this computer must allow requests from <code className="font-mono">{window.location.origin}</code>.</>}
          </span>
        </label>}

        <label className="grid gap-1.5 text-[13px] font-medium">API key
          <input type="password" value={key} placeholder={keyHint} autoComplete="off" spellCheck={false} data-1p-ignore="" data-lpignore="true"
            onChange={event => { setKey(event.target.value); invalidate(); }} className={cn(fieldClass, 'h-9 font-mono font-normal')}/>
          {keyUrl && <a href={keyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 justify-self-start text-xs font-normal text-muted underline underline-offset-2 hover:text-ink">Get a key from {label}<ArrowUpRight className="size-3" aria-hidden="true"/></a>}
        </label>

        {models && <div className="grid gap-1.5">
          <p role="status" className="flex items-center gap-1.5 text-[13px]"><CircleCheck className="size-4 text-success" aria-hidden="true"/>{models.length ? 'Connected. Choose a model.' : 'This server does not list its models. Type a model name.'}</p>
          <label className="grid gap-1.5 text-[13px] font-medium">Model
            {models.length && provider !== 'custom'
              ? <select value={model} onChange={event => setModel(event.target.value)} className={cn(fieldClass, 'h-9 font-normal')}>
                {!model && <option value="">Choose a model</option>}
                {models.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
              // Aggregators list hundreds of models, so let the user type to find one.
              : <><input value={model} list={`${id}-models`} onChange={event => setModel(event.target.value)} placeholder="Type to search" spellCheck={false} autoComplete="off" className={cn(fieldClass, 'h-9 font-mono font-normal')}/>
                <datalist id={`${id}-models`}>{models.map(item => <option key={item.id} value={item.id}/>)}</datalist></>}
          </label>
          {model === 'claude-opus-5-6' && <p className="text-xs text-muted">Anthropic keeps requests to this model for 30 days. If your organization uses zero data retention, choose another model, such as Claude Opus 5.5.</p>}
        </div>}

        <label className="flex items-start gap-2.5 text-[13px]"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} className="mt-1"/>
          <span>Remember on this device
            <span className="block text-xs text-muted">{remember ? 'The key is saved unencrypted in this browser. Anyone who uses this browser profile could read it.' : 'Otherwise the key is forgotten when you close this tab.'}</span></span></label>

        {error && <p role="alert" className="flex gap-2 rounded-lg border border-warning/30 bg-warning/8 px-3 py-2.5 text-[13px]">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true"/><span className="min-w-0 [overflow-wrap:anywhere]">{error}</span>
        </p>}
        <div className="rounded-lg bg-code p-3.5 text-[13px] text-muted">
          <strong className="font-medium text-ink">Privacy and cost.</strong> Nothing is sent until you press a button in Assist or Test. Your key and text then go straight from this browser to {baseUrl ? providerName({ provider, baseUrl }) : 'the server you enter'}, never to us, and their terms and prices apply. A key with a spending limit is a good idea.
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

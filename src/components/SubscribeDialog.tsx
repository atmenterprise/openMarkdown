import { useState } from 'react';
import { ArrowUpRight, CircleCheck, Mail, Newspaper, TriangleAlert } from 'lucide-react';
import Button from './ui/Button';
import { Dialog, DialogClose, DialogContent } from './ui/Dialog';
import { readStored, storageKeys, writeStored } from '../lib/storage';
import { atmPrivacyUrl, newsletterUrl, submitSubscription, subscriptionProducts } from '../lib/subscription';
import type { FormEvent } from 'react';

const field = 'h-9 w-full rounded-md border border-border bg-bg px-3 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink/20';

/** Signup for Apps That Matter product updates, the same list as the form on www.appsthatmatter.uk. Opened only on request. */
export default function SubscribeDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [subscribed, setSubscribed] = useState(() => readStored(storageKeys.subscribed) === '1');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const data = new FormData(event.currentTarget);
    setSending(true);
    setError('');
    try {
      await submitSubscription({ email: String(data.get('email') ?? ''), name: String(data.get('name') ?? ''), product: String(data.get('product') ?? '') });
      writeStored(storageKeys.subscribed, '1');
      setSubscribed(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'We couldn’t save your subscription. Please try again.');
    } finally {
      setSending(false);
    }
  }

  return <Dialog open={open} onOpenChange={next => { if (!next) { setError(''); onClose(); } }}>
    <DialogContent eyebrow="Apps That Matter" title="Subscribe for updates" closeLabel="Close subscription form"
      description="Get an email when we launch a product or release new features in openMarkdown.">
      {subscribed
        ? <p role="status" className="flex gap-2.5 rounded-lg border border-success/30 bg-success/8 p-3.5">
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true"/>
          <span>You’re subscribed. Look out for product updates from Apps That Matter in your inbox.</span>
        </p>
        : <form className="grid gap-4" onSubmit={event => void submit(event)}>
          <label className="grid gap-1.5">
            <span className="text-[13px] font-medium">Email address</span>
            <input name="email" type="email" autoComplete="email" required className={field}/>
          </label>
          <label className="grid gap-1.5">
            <span className="text-[13px] font-medium">Name <span className="font-normal text-muted">(optional)</span></span>
            <input name="name" autoComplete="name" className={field}/>
          </label>
          <label className="grid gap-1.5">
            <span className="text-[13px] font-medium">Updates about</span>
            <select name="product" defaultValue={subscriptionProducts[0]} className={field}>
              {subscriptionProducts.map(product => <option key={product}>{product}</option>)}
            </select>
          </label>
          <p className="text-xs text-muted">
            By subscribing, you agree to receive Apps That Matter product emails. Only the details in this form are sent, never your documents. You can unsubscribe at any time.{' '}
            <a href={atmPrivacyUrl} target="_blank" rel="noreferrer" className="font-medium text-ink underline underline-offset-2">Privacy notice</a>
          </p>
          {error && <p role="alert" className="flex gap-2 rounded-lg border border-warning/30 bg-warning/8 px-3 py-2.5 text-[13px]">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true"/>{error}
          </p>}
          <Button type="submit" variant="primary" disabled={sending} className="justify-self-start">
            <Mail aria-hidden="true"/>{sending ? 'Subscribing…' : 'Subscribe to product updates'}
          </Button>
        </form>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <a href={newsletterUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink underline-offset-2 hover:underline">
          <Newspaper className="size-4" aria-hidden="true"/>Subscribe to the Substack newsletter<ArrowUpRight className="size-3.5 text-muted" aria-hidden="true"/>
        </a>
        <DialogClose asChild><Button>Close</Button></DialogClose>
      </div>
    </DialogContent>
  </Dialog>;
}

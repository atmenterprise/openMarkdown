import { Tabs } from 'radix-ui';
import { X } from 'lucide-react';
import Button from '../ui/Button';
import AssistTab from './AssistTab';
import CheckTab from './CheckTab';
import TestTab from './TestTab';
import { cn } from '../../lib/cn';
import type { ComponentProps } from 'react';

export type AgentTab = 'check' | 'assist' | 'test';
type Props = {
  tab: AgentTab;
  onTab: (tab: AgentTab) => void;
  onClose: () => void;
} & ComponentProps<typeof CheckTab> & ComponentProps<typeof AssistTab> & ComponentProps<typeof TestTab>;

const content = 'min-h-0 flex-1 overflow-y-auto outline-none data-[state=inactive]:hidden';

/** Check, Assist and Test for the open document. Mount with the document's id as `key`: replies belong to one document. */
export default function AgentPanel({ tab, onTab, onClose, ...props }: Props) {
  const problems = props.checks.length;
  return <Tabs.Root value={tab} onValueChange={value => onTab(value as AgentTab)} className="flex h-full min-h-0 flex-col">
    <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border pr-2 pl-3">
      <Tabs.List aria-label="Agent tools" className="flex min-w-0 flex-1 gap-1">
        {([['check', 'Check'], ['assist', 'Assist'], ['test', 'Test']] as const).map(([value, label]) => <Tabs.Trigger key={value} value={value}
          className={cn('flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-muted transition-colors hover:text-ink', tab === value && 'bg-hover text-ink')}>
          {label}{value === 'check' && problems > 0 && <span className="rounded-full bg-warning/15 px-1.5 text-[11px] text-ink tabular-nums">{problems}<span className="sr-only"> to look at</span></span>}
        </Tabs.Trigger>)}
      </Tabs.List>
      <Button variant="subtle" size="icon" aria-label="Close agent panel" onClick={onClose}><X aria-hidden="true"/></Button>
    </div>
    <Tabs.Content value="check" className={content}><CheckTab {...props}/></Tabs.Content>
    {/* Kept mounted so a reply survives a look at another tab. */}
    <Tabs.Content value="assist" forceMount className={content}><AssistTab {...props}/></Tabs.Content>
    <Tabs.Content value="test" forceMount className={content}><TestTab {...props}/></Tabs.Content>
  </Tabs.Root>;
}

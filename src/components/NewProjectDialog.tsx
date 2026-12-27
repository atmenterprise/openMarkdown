import { useId, useState } from 'react';
import { FilePlus2, TriangleAlert } from 'lucide-react';
import Button from './ui/Button';
import { Dialog, DialogContent } from './ui/Dialog';
import { fieldClass } from './ui/field';
import { templateIds, templates } from '../content/templates';
import { cn } from '../lib/cn';
import { fileNameProblem } from '../lib/projectFiles';
import { maxDescriptionLength, skillNameProblem } from '../lib/skillChecks';
import type { FormEvent } from 'react';
import type { TemplateId } from '../content/templates';
import type { ProjectFile } from '../lib/projectFiles';

/** `draft` keeps the files in this browser; `pick` asks for a folder; anything else is an open folder's id. */
export type Destination = { id: string; label: string; /** Where in the folder files of this template go, ending in a slash. */ prefix: (template: TemplateId) => string };

type Props = {
  template: TemplateId;
  destinations: Destination[];
  initialDestination: string;
  /** Resolves with a message when the files could not be created, so the user can correct the form. */
  onCreate: (files: ProjectFile[], destination: string, template: TemplateId) => Promise<string | null>;
  onClose: () => void;
};

const instructionNames = ['AGENTS.md', 'CLAUDE.md'];

/** Mounted only while open, so every use starts from a clean form. */
export default function NewProjectDialog({ template: initialTemplate, destinations, initialDestination, onCreate, onClose }: Props) {
  const id = useId();
  const [template, setTemplate] = useState(initialTemplate);
  const [name, setName] = useState('');
  const [fixedName, setFixedName] = useState(instructionNames[0]);
  const [description, setDescription] = useState('');
  const [references, setReferences] = useState(false);
  const [scripts, setScripts] = useState(false);
  const [destination, setDestination] = useState(initialDestination);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const { naming, descriptionLabel, descriptionPlaceholder, namePlaceholder, files } = templates[template];
  const chosenName = naming === 'fixed' ? fixedName : name.trim();
  const problem = naming === 'identifier' ? skillNameProblem(chosenName) : naming === 'file' ? fileNameProblem(chosenName) : null;
  const tooLong = description.length > maxDescriptionLength;
  const isDraft = destination === 'draft';
  // Scripts are not documents, so a draft held as browser tabs has no place for them.
  const planned = problem ? [] : files({ name: chosenName, description: description.trim(), references, scripts: scripts && !isDraft });
  const target = destinations.find(item => item.id === destination);
  const prefix = target?.prefix(template) ?? '';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (problem || tooLong || busy) return;
    setBusy(true);
    setError('');
    const message = await onCreate(planned.map(file => ({ ...file, path: prefix + file.path })), destination, template);
    if (message === null) return;
    setError(message);
    setBusy(false);
  };

  return <Dialog open onOpenChange={next => { if (!next) onClose(); }}>
    <DialogContent title="New" description={templates[template].summary} closeLabel="Close" footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" type="submit" form={id} disabled={Boolean(problem) || tooLong || busy}><FilePlus2 aria-hidden="true"/>{busy ? 'Creating…' : 'Create'}</Button>
    </>}>
      <form id={id} className="grid gap-4" onSubmit={event => void submit(event)}>
        <label className="grid gap-1.5 text-[13px] font-medium">Type
          <select value={template} onChange={event => { setTemplate(event.target.value as TemplateId); setError(''); }} className={cn(fieldClass, 'h-9 font-normal')}>
            {templateIds.map(item => <option key={item} value={item}>{templates[item].label}</option>)}
          </select>
        </label>
        {naming === 'fixed'
          ? <label className="grid gap-1.5 text-[13px] font-medium">File
            <select value={fixedName} onChange={event => setFixedName(event.target.value)} className={cn(fieldClass, 'h-9 font-normal')}>
              {instructionNames.map(item => <option key={item}>{item}</option>)}
            </select>
          </label>
          : <label className="grid gap-1.5 text-[13px] font-medium">Name
            {/* Spaces become hyphens while typing, which is the most common slip in a skill name. */}
            <input key={template} autoFocus value={name} placeholder={namePlaceholder} spellCheck={false} autoComplete="off" aria-invalid={Boolean(name && problem)} aria-describedby={`${id}-name`}
              onChange={event => { setName(naming === 'identifier' ? event.target.value.toLowerCase().replace(/[\s_]+/g, '-') : event.target.value); setError(''); }}
              className={cn(fieldClass, 'h-9 font-mono font-normal')}/>
            <span id={`${id}-name`} className={cn('text-xs font-normal', name && problem ? 'text-red-600 dark:text-red-400' : 'text-muted')}>
              {name && problem ? problem : naming === 'identifier' ? 'Lowercase letters, numbers and hyphens.' : 'The file extension is added for you.'}
            </span>
          </label>}
        {descriptionLabel && <label className="grid gap-1.5 text-[13px] font-medium">{descriptionLabel}
          <textarea value={description} rows={3} placeholder={descriptionPlaceholder} aria-invalid={tooLong} aria-describedby={`${id}-description`}
            onChange={event => setDescription(event.target.value.replace(/\s*\n\s*/g, ' '))} className={cn(fieldClass, 'resize-y py-2 leading-relaxed font-normal')}/>
          <span id={`${id}-description`} className={cn('text-xs font-normal', tooLong ? 'text-red-600 dark:text-red-400' : 'text-muted')}>
            {description.length} of {maxDescriptionLength} characters. You can also leave this for later.
          </span>
        </label>}
        {template === 'skill' && <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-[13px] font-medium">Also add</legend>
          <label className="flex items-start gap-2.5 text-[13px]"><input type="checkbox" checked={references} onChange={event => setReferences(event.target.checked)} className="mt-0.5"/>
            <span>references/ <span className="text-muted">for detail the agent reads only when needed</span></span></label>
          <label className={cn('flex items-start gap-2.5 text-[13px]', isDraft && 'opacity-60')}><input type="checkbox" checked={scripts && !isDraft} disabled={isDraft} onChange={event => setScripts(event.target.checked)} className="mt-0.5"/>
            <span>scripts/ <span className="text-muted">{isDraft ? 'needs a folder on disk' : 'with an example the agent can run'}</span></span></label>
        </fieldset>}
        <label className="grid gap-1.5 text-[13px] font-medium">Save in
          <select value={destination} onChange={event => { setDestination(event.target.value); setError(''); }} className={cn(fieldClass, 'h-9 font-normal')}>
            {destinations.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        {planned.length > 0 && <div className="rounded-lg bg-code px-3 py-2.5 text-xs text-muted">
          Creates
          <ul role="list" className="mt-1 font-mono text-ink">{planned.map(file => <li key={file.path} className="break-all">{prefix}{file.path}</li>)}</ul>
        </div>}
        {error && <p role="alert" className="flex gap-2 rounded-lg border border-warning/30 bg-warning/8 px-3 py-2.5 text-[13px]">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true"/>{error}
        </p>}
      </form>
    </DialogContent>
  </Dialog>;
}

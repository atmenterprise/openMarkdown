import { defaultUrlTransform } from 'react-markdown';
import { useId, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Bold, ChevronDown, Code, Image, Italic, Link, List, ListOrdered, ListTodo, Quote, SquareCode, Strikethrough, Table } from 'lucide-react';
import Button from './ui/Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/DropdownMenu';
import { Tooltip } from './ui/Tooltip';
import { diffText, formatLines, insertBlock, mapOffset, replaceRange, wrapSelection } from '../lib/markdownEditing';
import type { LucideIcon } from 'lucide-react';
import type { Ref } from 'react';
import type { Edit, LineFormat, Selection } from '../lib/markdownEditing';

export type MarkdownEditorHandle = {
  /**
   * Replace the text with `next` (a newer copy from disk, or an agent's rewrite) as one minimal,
   * undoable edit, keeping the caret, selection and scroll position. With `highlight`, select and
   * reveal the changed text instead. `onChange` receives the new text, as it must for a controlled
   * textarea. Returns false when the textarea could not be edited in place (e.g. it is hidden in
   * the Preview layout); the caller then updates `value` as usual.
   */
  replaceFromOutside: (next: string, options?: { highlight?: boolean }) => boolean;
  /** Replace `start…end` with `text` as one undoable edit. Same contract as `replaceFromOutside`. */
  replaceRange: (start: number, end: number, text: string, options?: { highlight?: boolean }) => boolean;
  /** The textarea's selection, which the browser keeps while focus is elsewhere. */
  getSelection: () => Selection | null;
  /** Put the caret at `offset` and smoothly scroll it to the top of the editor. False when hidden. */
  revealOffset: (offset: number, options?: { focus?: boolean }) => boolean;
};

type Props = {
  value: string;
  fontSize: number;
  onChange: (value: string) => void;
  ref?: Ref<MarkdownEditorHandle>;
};
type LinkKind = 'link' | 'image';

const modifier = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl+';
const inlineOptions: { name: string; icon: LucideIcon; marker: string; placeholder: string; shortcut?: string }[] = [
  { name: 'Bold', icon: Bold, marker: '**', placeholder: 'bold text', shortcut: 'b' },
  { name: 'Italic', icon: Italic, marker: '*', placeholder: 'italic text', shortcut: 'i' },
  { name: 'Strikethrough', icon: Strikethrough, marker: '~~', placeholder: 'text to cross out' },
  { name: 'Inline code', icon: Code, marker: '`', placeholder: 'code' },
];
const lineOptions = [
  { name: 'Bulleted list', icon: List, format: 'bullet' },
  { name: 'Numbered list', icon: ListOrdered, format: 'number' },
  { name: 'Checklist', icon: ListTodo, format: 'task' },
  { name: 'Quote', icon: Quote, format: 'quote' },
] satisfies { name: string; icon: LucideIcon; format: LineFormat }[];
const styleOptions = [
  { name: 'Normal text', format: 'paragraph', className: 'text-[13px]' },
  { name: 'Heading 1', format: 'heading1', className: 'text-lg font-bold' },
  { name: 'Heading 2', format: 'heading2', className: 'text-base font-semibold' },
  { name: 'Heading 3', format: 'heading3', className: 'text-sm font-semibold' },
] satisfies { name: string; format: LineFormat; className: string }[];

function ToolButton({ label, icon: Icon, onClick, ...props }: { label: string; icon: LucideIcon; onClick: () => void; 'aria-expanded'?: boolean; 'aria-controls'?: string }) {
  return <Tooltip label={label}>
    <Button variant="subtle" size="icon" className="size-7" aria-label={label} onClick={onClick} {...props}><Icon aria-hidden="true"/></Button>
  </Tooltip>;
}
const Divider = () => <span className="mx-1 h-4 w-px shrink-0 bg-border" aria-hidden="true"/>;

/** Scroll a (wrapping) textarea so `offset` sits near the top, measured with an off-screen copy of its text. */
function scrollToOffset(field: HTMLTextAreaElement, offset: number) {
  const style = getComputedStyle(field);
  const mirror = document.createElement('div');
  for (const property of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'tabSize',
    'paddingTop', 'paddingRight', 'paddingLeft', 'wordBreak', 'overflowWrap'] as const) {
    mirror.style[property] = style[property];
  }
  Object.assign(mirror.style, { position: 'absolute', top: '0', left: '-9999px', visibility: 'hidden', whiteSpace: 'pre-wrap',
    boxSizing: 'border-box', width: `${field.clientWidth}px` });
  const marker = document.createElement('span');
  marker.textContent = '\u200b';
  mirror.append(field.value.slice(0, offset), marker);
  document.body.append(mirror);
  const top = marker.offsetTop - parseFloat(style.paddingTop);
  mirror.remove();
  field.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

export default function MarkdownEditor({ value, fontSize, onChange, ref }: Props) {
  const textarea = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<Selection | null>(null);
  const replacing = useRef(false);
  const formId = useId();
  const [insert, setInsert] = useState<{ kind: LinkKind; range: Selection } | null>(null);
  const [url, setUrl] = useState('');
  const [label, setLabel] = useState('');
  const [addressError, setAddressError] = useState('');

  const selection = (): Selection => {
    const field = textarea.current!;
    return { start: field.selectionStart, end: field.selectionEnd };
  };

  useLayoutEffect(() => {
    if (pending.current && textarea.current) {
      textarea.current.setSelectionRange(pending.current.start, pending.current.end);
      pending.current = null;
    }
  }, [value]);

  /** Apply `edit` through the browser's editing command so it lands on the undo stack. */
  function editInPlace(edit: Edit, highlight: boolean) {
    const field = textarea.current;
    // A hidden textarea (Preview layout) cannot take focus, so editing it in place would fail.
    if (!field || !field.getClientRects().length) return false;
    const next = field.value.slice(0, edit.start) + edit.text + field.value.slice(edit.end);
    if (next === field.value) return true;
    const previousFocus = document.activeElement;
    const { selectionStart, selectionEnd, selectionDirection, scrollTop, scrollLeft } = field;
    let applied = false;
    replacing.current = true;
    try {
      field.focus({ preventScroll: true });
      field.setSelectionRange(edit.start, edit.end);
      const inserted = edit.text ? document.execCommand('insertText', false, edit.text) : document.execCommand('delete');
      if (!inserted || field.value !== next) return false;
      applied = true;
      if (highlight) {
        field.setSelectionRange(edit.start, edit.start + edit.text.length);
        field.scrollTop = scrollTop;
        scrollToOffset(field, edit.start);
        field.classList.remove('agent-flash');
        void field.offsetWidth; // restart the animation
        field.classList.add('agent-flash');
      } else {
        field.setSelectionRange(mapOffset(selectionStart, edit), mapOffset(selectionEnd, edit), selectionDirection ?? undefined);
        field.scrollTop = scrollTop;
        field.scrollLeft = scrollLeft;
      }
      return true;
    } finally {
      replacing.current = false;
      // A highlighted change keeps focus so its selection stays visible.
      if (previousFocus !== field && !(highlight && applied)) {
        if (previousFocus instanceof HTMLElement && previousFocus !== document.body) previousFocus.focus({ preventScroll: true });
        else field.blur();
      }
    }
  }

  useImperativeHandle(ref, () => ({
    replaceFromOutside(next, options) {
      if (!textarea.current) return false;
      const edit = diffText(textarea.current.value, next);
      return edit === null || editInPlace(edit, options?.highlight === true);
    },
    replaceRange(start, end, text, options) {
      return editInPlace(replaceRange(start, end, text), options?.highlight === true);
    },
    getSelection() {
      const field = textarea.current;
      return field ? { start: field.selectionStart, end: field.selectionEnd } : null;
    },
    revealOffset(offset, options) {
      const field = textarea.current;
      if (!field || !field.getClientRects().length) return false;
      if (options?.focus) field.focus({ preventScroll: true });
      field.setSelectionRange(offset, offset);
      scrollToOffset(field, offset);
      return true;
    },
  }), []);

  function apply(edit: Edit) {
    const field = textarea.current!;
    const scroll = { top: field.scrollTop, left: field.scrollLeft };
    const next = value.slice(0, edit.start) + edit.text + value.slice(edit.end);
    field.focus();
    if (next !== value) {
      field.setSelectionRange(edit.start, edit.end);
      // Use the browser's editing transaction so toolbar changes can be undone with typing.
      const inserted = document.execCommand('insertText', false, edit.text);
      if (!inserted || field.value !== next) pending.current = edit.selection;
      onChange(next);
    }
    field.setSelectionRange(edit.selection.start, edit.selection.end);
    field.scrollTop = scroll.top;
    field.scrollLeft = scroll.left;
  }

  function openInsert(kind: LinkKind) {
    const range = selection();
    const text = value.slice(range.start, range.end).trim();
    setLabel(text);
    setUrl('');
    setAddressError('');
    setInsert({ kind, range });
  }

  function closeInsert() {
    setInsert(null);
    textarea.current?.focus();
  }

  function addBlock(kind: 'code' | 'table') {
    const range = selection();
    const lineEnd = value.indexOf('\n', range.end);
    const position = lineEnd === -1 ? value.length : lineEnd;
    const lineStart = range.start === 0 ? 0 : value.lastIndexOf('\n', range.start - 1) + 1;
    const onEmptyLine = range.start === range.end && !value.slice(lineStart, position).trim();
    const insertion = onEmptyLine ? range : { start: position, end: position };
    if (kind === 'table') {
      const table = '| Column 1 | Column 2 |\n| --- | --- |\n| Cell 1 | Cell 2 |';
      apply(insertBlock(value, insertion, table, 2, 10));
      return;
    }
    const code = value.slice(range.start, range.end) || 'Type code here';
    const fence = '`'.repeat(Array.from(code.matchAll(/^`+/gm)).reduce((length, match) => Math.max(length, match[0].length + 1), 3));
    const first = fence.length + 1;
    apply(insertBlock(value, range.start === range.end ? insertion : range, fence + '\n' + code + '\n' + fence, first, first + code.length));
  }

  return <>
    <div className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-border bg-surface px-2 py-1" role="group" aria-label="Text formatting">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="subtle" size="sm" className="h-7 gap-1 px-2" aria-label="Paragraph style">Text<ChevronDown className="size-3.5!" aria-hidden="true"/></Button>
        </DropdownMenuTrigger>
        {/* Keep focus in the textarea that apply() just edited, rather than returning it to the trigger. */}
        <DropdownMenuContent align="start" className="min-w-40" onCloseAutoFocus={event => event.preventDefault()}>
          {styleOptions.map(({ name, format, className }) => <DropdownMenuItem key={format} className={className} onSelect={() => apply(formatLines(value, selection(), format))}>{name}</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
      <Divider/>
      {inlineOptions.map(option => <ToolButton key={option.name} icon={option.icon} label={option.shortcut ? `${option.name} (${modifier}${option.shortcut.toUpperCase()})` : option.name}
        onClick={() => apply(wrapSelection(value, selection(), option.marker, option.placeholder))}/>)}
      <Divider/>
      {lineOptions.map(({ name, icon, format }) => <ToolButton key={format} icon={icon} label={name} onClick={() => apply(formatLines(value, selection(), format))}/>)}
      <Divider/>
      <ToolButton icon={Link} label="Link" onClick={() => openInsert('link')} aria-expanded={insert?.kind === 'link'} aria-controls={insert?.kind === 'link' ? formId : undefined}/>
      <ToolButton icon={Image} label="Image" onClick={() => openInsert('image')} aria-expanded={insert?.kind === 'image'} aria-controls={insert?.kind === 'image' ? formId : undefined}/>
      <ToolButton icon={SquareCode} label="Code block" onClick={() => addBlock('code')}/>
      <ToolButton icon={Table} label="Table" onClick={() => addBlock('table')}/>
    </div>
    {insert && <form id={formId} className="flex shrink-0 flex-wrap items-end gap-2 border-b border-border bg-surface px-3 py-2.5" aria-label={insert.kind === 'link' ? 'Insert link' : 'Insert image'} onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); closeInsert(); }
    }} onSubmit={event => {
      event.preventDefault();
      const entered = url.trim();
      if (!entered) return;
      const address = /^(?:[\w-]+\.)+[a-z]{2,}(?=[:/?#]|$)/i.test(entered) ? 'https://' + entered : entered;
      const title = (label.trim() || (insert.kind === 'image' ? 'Image' : address)).replace(/[\\[\]]/g, '\\$&').replace(/\r?\n/g, ' ');
      const target = address.replace(/[\s<>\\]/g, character => encodeURIComponent(character));
      if (!defaultUrlTransform(target)) {
        setAddressError('Enter a web address or a relative path.');
        return;
      }
      const syntax = (insert.kind === 'image' ? '![' : '[') + title + '](<' + target + '>)';
      setInsert(null);
      apply(replaceRange(insert.range.start, insert.range.end, syntax));
    }}>
      <label className="min-w-32 flex-1 text-xs text-muted">{insert.kind === 'link' ? 'Link text' : 'Image description'}<input className="mt-1 block h-8 w-full rounded-md border border-border bg-bg px-2.5 text-[13px] text-ink outline-none focus:ring-2 focus:ring-ink/20 aria-[invalid=true]:border-red-500" value={label} onChange={event => setLabel(event.target.value)} /></label>
      <label className="min-w-32 flex-[2] text-xs text-muted">{insert.kind === 'link' ? 'Link address' : 'Image address'}<input className="mt-1 block h-8 w-full rounded-md border border-border bg-bg px-2.5 text-[13px] text-ink outline-none focus:ring-2 focus:ring-ink/20 aria-[invalid=true]:border-red-500" autoFocus required value={url} aria-invalid={Boolean(addressError)} aria-describedby={addressError ? formId + '-error' : undefined}
        onChange={event => { setUrl(event.target.value); setAddressError(''); }} placeholder="https://example.com" /></label>
      <Button variant="primary" type="submit">Insert</Button>
      <Button onClick={closeInsert}>Cancel</Button>
      {addressError && <span id={formId + '-error'} className="basis-full text-xs text-red-600 dark:text-red-400" role="alert">{addressError}</span>}
    </form>}
    <div className="relative flex min-h-20 flex-1">
      <textarea ref={textarea} aria-label="Markdown editor" spellCheck={false} value={value} placeholder="Write here, then use the toolbar to format your text." style={{ fontSize }}
        className="size-full resize-none bg-transparent px-6 pt-6 pb-16 font-mono leading-[1.8] text-ink [tab-size:2] outline-none placeholder:text-muted/70 md:px-8"
        onChange={event => {
          // An outside replacement must not close the link/image form the user may be filling in.
          if (insert && !replacing.current) setInsert(null);
          onChange(event.target.value);
        }}
        onKeyDown={event => {
          if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
          const option = inlineOptions.find(item => item.shortcut === event.key.toLowerCase());
          if (option) {
            event.preventDefault();
            apply(wrapSelection(value, selection(), option.marker, option.placeholder));
          }
        }}/>
    </div>
  </>;
}

import { ArrowLeft, ArrowRight, CircleCheck, MapPin, PanelRight, Plus, WandSparkles, X } from 'lucide-react';
import Button from './ui/Button';
import type { GuideStep } from '../content/guides';

type Props = {
  label: string;
  step: GuideStep;
  index: number;
  total: number;
  done: boolean;
  /** Set while another file of the practice skill is open: goes back to the file the lesson is about. */
  onReturn?: () => void;
  onStep: (index: number) => void;
  onTool: (tool: NonNullable<GuideStep['tool']>) => void;
  /** Absent when the text the step is about is no longer there. */
  onShow?: () => void;
  onExample: () => void;
  onCreate: () => void;
  onExit: () => void;
};

const toolLabels = { check: 'Open Check', assist: 'Open Assist', test: 'Open Test' };

/** The current step of a lesson, above the practice document. */
export default function GuideBar({ label, step, index, total, done, onReturn, onStep, onTool, onShow, onExample, onCreate, onExit }: Props) {
  const { tool } = step;
  const last = index === total - 1;
  return <section aria-label="Interactive guide" className="shrink-0 border-b border-border bg-accent/10 px-4 py-3 text-[13px]">
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="text-xs text-muted tabular-nums">{label} guide · Step {index + 1} of {total}</p>
        <h2 className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold">
          {!onReturn && done && <CircleCheck className="size-4 shrink-0 text-success" aria-hidden="true"/>}{step.title}{!onReturn && done && <span className="text-xs font-normal text-muted">Done</span>}
        </h2>
        <p className="mt-1 max-w-3xl leading-relaxed text-muted">{onReturn ? 'This file belongs to your practice skill. Write a line in it if you like, then go back to SKILL.md.' : step.text}</p>
      </div>
      <Button variant="subtle" size="icon" className="-mt-1 -mr-1" aria-label="Leave the guide and keep the document" title="Leave the guide" onClick={onExit}><X aria-hidden="true"/></Button>
    </div>
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
      {onReturn ? <Button variant="primary" onClick={onReturn}><ArrowLeft aria-hidden="true"/>Back to SKILL.md</Button> : <>
        {tool && <Button onClick={() => onTool(tool)}><PanelRight aria-hidden="true"/>{toolLabels[tool]}</Button>}
        {onShow && !done && <Button onClick={onShow}><MapPin aria-hidden="true"/>Show me where</Button>}
        {step.example && !done && <Button onClick={onExample}><WandSparkles aria-hidden="true"/>Do it for me</Button>}
        {last && <Button onClick={onCreate}><Plus aria-hidden="true"/>Create my own</Button>}
        <span className="ml-auto flex gap-1.5">
          <Button variant="subtle" disabled={index === 0} onClick={() => onStep(index - 1)}>Back</Button>
          {last ? <Button variant="primary" onClick={onExit}>Finish</Button>
            : <Button variant={done || !step.done ? 'primary' : 'outline'} onClick={() => onStep(index + 1)}>{done || !step.done ? 'Next' : 'Skip'}<ArrowRight aria-hidden="true"/></Button>}
        </span>
      </>}
    </div>
  </section>;
}

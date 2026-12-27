import { Bot, FileText, MessageSquareText, ScrollText, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { DocumentKind } from '../lib/agentDocs';

/** One icon per kind of agent file, used on the home screen, in the sidebar and in the header. */
export const kindIcons: Record<DocumentKind, LucideIcon> = {
  skill: Sparkles, prompt: MessageSquareText, instructions: ScrollText, subagent: Bot, document: FileText,
};

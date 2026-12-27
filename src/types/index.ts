/** How far the user is in a lesson of the interactive guide. */
export type GuideProgress = { guide: 'skill' | 'prompt' | 'instructions' | 'subagent' | 'document'; step: number };

export interface MarkdownTab {
  id: string;          // Unique ID (e.g. uuid or timestamp)
  name: string;        // Filename, e.g. "README.md"
  content: string;     // Raw markdown text content
  isDirty: boolean;    // Flag indicating if edits have been made
  path?: string;       // Slash-separated path inside its folder or draft project, e.g. "pdf-forms/SKILL.md"
  draftProject?: string; // Id shared by the files of a project that so far exists only in this browser
  practice?: GuideProgress; // Set on the document a lesson works on, until the user leaves the lesson
}

export type LayoutMode = 'split' | 'editor' | 'preview';

export type ThemeMode = 'light' | 'dark' | 'sepia';

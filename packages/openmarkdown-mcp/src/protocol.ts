/**
 * Wire protocol between this bridge and openMarkdown browser tabs (and other bridge processes).
 * The web app keeps its own copy in src/lib/agentBridge.ts: bump `protocolVersion` in both
 * places when a message shape changes.
 */
export const protocolVersion = 1;

/** Sent by a tab when it connects and whenever it gains focus or becomes visible. */
export type HelloMessage = { type: 'hello'; protocol: number; focused: boolean; visible: boolean };
export type FocusMessage = { type: 'focus'; focused: boolean; visible: boolean };
export type RequestMessage = { type: 'request'; id: string; method: string; params?: unknown; timeoutMs?: number };
export type ResponseMessage =
  | { type: 'response'; id: string; result: unknown }
  | { type: 'response'; id: string; error: { message: string } };

export type BrowserMessage = HelloMessage | FocusMessage | ResponseMessage;

export type SelectionRange = { start: number; end: number; startLine: number; endLine: number };

export type ActiveDocument = {
  fileName: string;
  isDirty: boolean;
  linkedToDisk: boolean;
  fullMarkdown: string;
  selectedText: string;
  selectionRange: SelectionRange;
  cursorLine: number;
};

export type UpdateContentParams = { mode: 'selection' | 'full'; markdown: string; highlightDiff?: boolean };
export type UpdateContentResult = { fileName: string; mode: 'selection' | 'full'; replacedRange: SelectionRange; undoable: boolean };

export type ScrollToHeadingParams = { headingText: string };
export type ScrollToHeadingResult = { heading: string; level: number; line: number; scrolled: ('editor' | 'preview')[] };

export type OpenDocumentParams = { title: string; markdown: string; sourcePath?: string };
export type OpenDocumentResult = { fileName: string; focused: boolean };

/** Methods a browser tab answers. */
export type BrowserMethods = {
  getActiveDocument: { params: undefined; result: ActiveDocument };
  updateContent: { params: UpdateContentParams; result: UpdateContentResult };
  scrollToHeading: { params: ScrollToHeadingParams; result: ScrollToHeadingResult };
  openDocument: { params: OpenDocumentParams; result: OpenDocumentResult };
  focus: { params: undefined; result: { focused: boolean } };
};
export type BrowserMethod = keyof BrowserMethods;

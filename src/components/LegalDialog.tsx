import Button from './ui/Button';
import { Dialog, DialogClose, DialogContent } from './ui/Dialog';

export type LegalSection = 'privacy' | 'disclaimer';

export default function LegalDialog({ section, onClose }: { section: LegalSection | null; onClose: () => void }) {
  return <Dialog open={section !== null} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent eyebrow="openMarkdown" title={section === 'privacy' ? 'Privacy' : 'Disclaimer'} closeLabel="Close window" className="w-[min(640px,calc(100vw-2rem))]"
      footer={<DialogClose asChild><Button variant="primary">Close</Button></DialogClose>}>
      <div className="text-muted [&_a]:font-medium [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-2 [&_h3]:mt-6 [&_h3]:mb-1.5 [&_h3]:font-semibold [&_h3]:text-ink [&_p]:my-3">
      {section === 'privacy' ? <>
        <p>openMarkdown is a free, public editor for Markdown and AI agent files, provided by <a href="https://www.appsthatmatter.uk" target="_blank" rel="noreferrer">Apps That Matter</a>. This notice explains how the app handles your documents and data.</p>
        <h3>Your documents stay in your browser</h3>
        <p>Files you upload, drag in, or open from your desktop are read and processed on your device. openMarkdown has no application server and does not send your document contents to Apps That Matter. Their contents leave your device only through the optional features described below: share links, coding agents and connected models.</p>
        <h3>No accounts, analytics, or advertising</h3>
        <p>There is no sign-in, tracking cookie, analytics script, or advertising in this app. We do not collect, sell, or use your content to train AI models.</p>
        <h3>Share links</h3>
        <p>A share link contains a compressed copy of the document and its filename inside the link itself. Anyone with the link can read and forward that copy, and it cannot be revoked. Do not use share links for confidential, personal, or sensitive information.</p>
        <h3>Coding agents (optional)</h3>
        <p>If you turn on the Agent bridge, openMarkdown connects to the openmarkdown-mcp program on your own computer (address 127.0.0.1) so coding agents you run, such as Claude Code or Codex CLI, can read and edit the open document. Documents then pass to that program and to the agent, which may send them to its AI provider under that provider’s terms. The bridge is off unless you turn it on, or an agent you run opens openMarkdown for you; turn it off at any time under Agent bridge in the sidebar.</p>
        <h3>Connected models (optional)</h3>
        <p>You can connect a model by signing in with OpenRouter, by using a model on your own computer, or with an API key you paste. When you press a button in <strong>Assist</strong> or <strong>Test</strong>, the open document, any files you tick and what you typed go straight from your browser to the service you chose. Connecting asks that service for its list of models. OpenRouter passes your text on to the company that runs the model you pick. Nothing passes through Apps That Matter. The provider’s own terms, prices and data retention apply, so do not send content you may not share with them.</p>
        <p>Your key is held only in this page’s memory. It is never saved, and reloading or closing the page forgets it. This browser remembers which service and model you used last, without the key. Keys are never included in share links, exports or the agent bridge. A key made by signing in stays valid at OpenRouter until it expires or you delete it there.</p>
        <h3>Product updates (optional)</h3>
        <p>If you choose <strong>Subscribe for updates</strong>, the email address, optional name and product you enter are sent to Formspree, which collects signups for Apps That Matter, so we can email you product updates. Your documents are never included. A note that you subscribed is kept in this browser’s local storage. The Substack newsletter link opens Substack’s own signup. You can unsubscribe at any time; see the <a href="https://www.appsthatmatter.uk/privacy/" target="_blank" rel="noreferrer">Apps That Matter privacy notice</a>.</p>
        <h3>Storage between visits</h3>
        <p>Open documents, filenames, edits, the selected document, and display preferences are stored in this browser’s local storage so you can return to them later. Older session storage may be read to preserve documents from a previous version.</p>
        <p>Close a document using its × button to remove it from the saved document list. To remove all stored app data, clear this website’s site data in your browser settings. Downloaded copies remain on your device until you delete them separately.</p>
        <h3>Shared devices and storage limits</h3>
        <p>Anyone using the same browser profile may be able to reopen saved documents. Browser storage is not a secure vault or a backup. Private browsing, clearing site data, browser cleanup, or storage limits can remove or prevent saved data. Keep downloaded copies of important work.</p>
        <h3>External services and content</h3>
        <p>Images referenced in Markdown may load from external servers, and links you open may take you to third-party websites. These requests can share your IP address and standard browser request information with those services. Their own privacy policies apply.</p>
        <p>The website is hosted on GitHub Pages, which may process connection information, such as IP addresses and browser details, when serving the website.</p>
        <h3>Contact</h3>
        <p>Questions about this notice can be sent through the <a href="https://www.appsthatmatter.uk" target="_blank" rel="noreferrer">Apps That Matter</a> website.</p>
      </> : <>
        <p>openMarkdown is a free, public tool from <a href="https://www.appsthatmatter.uk" target="_blank" rel="noreferrer">Apps That Matter</a> for viewing and editing Markdown: the format used for notes, documentation, data, and the prompts and output of AI agents. Documents are provided by the people using the tool; they are not reviewed or approved by Apps That Matter.</p>
        <h3>Your content and permissions</h3>
        <p>Only open and use content you have permission to access, edit, and reproduce. You are responsible for checking the accuracy of your documents and respecting copyright, privacy, and other people’s rights.</p>
        <h3>AI-generated content</h3>
        <p>Text produced by AI agents, connected models or other tools can contain errors, outdated information, or unsafe links. openMarkdown displays that content as written. Its checks cover the format of a skill, not whether the skill is correct or safe. Review it before you rely on, publish, or act on it.</p>
        <h3>No professional advice</h3>
        <p>Nothing displayed in openMarkdown is legal, financial, medical, or other professional advice from Apps That Matter.</p>
        <h3>Availability and backups</h3>
        <p>The tool is provided “as is” and “as available”, without warranties of any kind. Formatting, browser storage, exports, share links, and external content may not always work as expected. Keep independent backups and verify important information before relying on it. To the extent permitted by law, Apps That Matter is not liable for loss of data or other loss arising from use of the tool.</p>
        <h3>Third-party content</h3>
        <p>Links and images in a document can lead to content controlled by other parties. Their inclusion does not imply endorsement by Apps That Matter.</p>
      </>}
      </div>
    </DialogContent>
  </Dialog>;
}

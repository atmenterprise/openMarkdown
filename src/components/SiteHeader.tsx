import InstallButton from './InstallButton';
import DesktopSetupLink from './DesktopSetupLink';

type SiteHeaderProps = {
  editorHref?: string;
  desktopSetupCurrent?: boolean;
  // Only the workspace hosts the agent bridge dialog, so other views leave this out.
  onAgentBridge?: () => void;
  agentBridgeOn?: boolean;
};

export default function SiteHeader({ editorHref, desktopSetupCurrent, onAgentBridge, agentBridgeOn }: SiteHeaderProps) {
  return <header className="header">
    <a className="brand" href={editorHref ?? './'}>
      <img className="brand-mark" src="./favicon.svg?v=2" alt=""/>
      <span>open<span className="brand-light">Markdown</span><small>WORDS · DATA · AI AGENTS</small></span>
    </a>
    <div className="header-right">
      <DesktopSetupLink current={desktopSetupCurrent}/>
      {onAgentBridge && <button type="button" className="desktop-setup-link agent-bridge-link" onClick={onAgentBridge}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 7V3m6 4V3M6 7h12v4a6 6 0 0 1-12 0ZM12 17v4"/>
        </svg>
        Agent bridge{agentBridgeOn ? ' · On' : ''}
      </button>}
      <a className="support" href="https://buymeacoffee.com/atmenterpr4" target="_blank" rel="noreferrer" aria-label="Support the project">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 8h13v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3ZM17 9h2a3 3 0 1 1 0 6h-2M7 3v2m4-2v2"/>
        </svg>
        Support the project <span>↗</span>
      </a>
      {editorHref ? <a href={editorHref} className="button">Open editor</a> : <InstallButton/>}
    </div>
  </header>;
}

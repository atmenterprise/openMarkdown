/** Every key the app persists. Keep values stable: changing one drops saved user data. */
export const storageKeys = {
  tabs: 'openmarkdown_tabs',
  activeTab: 'openmarkdown_active_tab',
  layout: 'openmarkdown_layout',
  theme: 'openmarkdown_theme',
  fontSize: 'openmarkdown_font_size',
  /** 'collapsed' when the user hid the document sidebar on a wide screen. */
  sidebar: 'openmarkdown_sidebar',
  /** Sidebar width in pixels on wide screens, set by dragging its edge. */
  sidebarWidth: 'openmarkdown_sidebar_width',
  /** Port of the local openmarkdown-mcp bridge; empty when the user has not turned it on. */
  agentBridge: 'openmarkdown_agent_bridge',
  /** '1' once the user has subscribed to Apps That Matter product updates from this browser. */
  subscribed: 'openmarkdown_subscribed',
} as const;

/** Read persistent settings, falling back to documents from an older session. */
export function readStored(key: string): string | null {
  try {
    const persisted = localStorage.getItem(key);
    if (persisted !== null) return persisted;
  } catch { /* Storage may be blocked by browser settings. */ }
  try { return sessionStorage.getItem(key); } catch { return null; }
}

/** Remove legacy values only after a successful persistent write. */
export function writeStored(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
  } catch { return false; }
  try { sessionStorage.removeItem(key); } catch { /* Migration cleanup is optional. */ }
  return true;
}

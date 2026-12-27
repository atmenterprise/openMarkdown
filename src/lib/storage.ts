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
  /** 'open' while the Check/Assist/Test panel is shown on a wide screen. */
  agentPanel: 'openmarkdown_agent_panel',
  /** 'workspace' or 'home': which one this browser tab shows after a reload. Only for readSession/writeSession. */
  screen: 'openmarkdown_screen',
  agentPanelWidth: 'openmarkdown_agent_panel_width',
  /** 'dismissed' once the user has closed the notice about documents at the old address. */
  recoveryNotice: 'openmarkdown_recovery_notice',
  /** Provider, address and model used last. Never the key, which is not stored at all. */
  modelChoice: 'openmarkdown_model_choice',
  /** Where earlier versions could save an API key. Only ever removed. */
  modelConnection: 'openmarkdown_model_connection',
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

/** State of this browser tab only: it survives a reload but not a new visit. */
export function readSession(key: string): string | null {
  try { return sessionStorage.getItem(key); } catch { return null; }
}

export function writeSession(key: string, value: string) {
  try { sessionStorage.setItem(key, value); } catch { /* A reload then shows the start page again. */ }
}

/** Remove a value from both stores, whichever version of the app put it there. */
export function removeStored(key: string) {
  for (const store of [() => sessionStorage, () => localStorage]) {
    try { store().removeItem(key); } catch { /* Storage may be blocked by browser settings. */ }
  }
}

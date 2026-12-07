import { useCallback, useEffect, useState } from 'react';

type InstallPrompt = Event & { prompt: () => Promise<unknown> };

/**
 * The browser's "install this app" prompt, when it offers one. The event fires once per page load,
 * so listen from a component that is always mounted and pass `install` down.
 */
export function useInstallPrompt() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    const offer = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const installed = () => setPrompt(null);
    window.addEventListener('beforeinstallprompt', offer);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', offer);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);
  const install = useCallback(() => {
    if (!prompt) return;
    setPrompt(null);
    void prompt.prompt().catch(() => {});
  }, [prompt]);
  return prompt ? install : undefined;
}

import { useEffect, useState } from 'react';
import { MonitorDown } from 'lucide-react';
import Button from './ui/Button';

type InstallPrompt = Event & { prompt: () => Promise<unknown> };

export default function InstallButton({ variant = 'outline', size = 'sm' }: { variant?: 'outline' | 'nav'; size?: 'sm' | 'nav' }) {
  const [install, setInstall] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    const showInstall = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallPrompt);
    };
    const hideInstall = () => setInstall(null);
    window.addEventListener('beforeinstallprompt', showInstall);
    window.addEventListener('appinstalled', hideInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', showInstall);
      window.removeEventListener('appinstalled', hideInstall);
    };
  }, []);

  if (!install) return null;
  return <Button variant={variant} size={size} aria-label="Install OpenMarkdown" onClick={() => {
    setInstall(null);
    void install.prompt().catch(() => {});
  }}><MonitorDown aria-hidden="true"/>Install app</Button>;
}

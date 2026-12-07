import { Monitor } from 'lucide-react';
import Button from './ui/Button';
import { desktopSetupLabel, localFilesHash } from '../lib/siteRoutes';

export default function DesktopSetupLink({ current, variant = 'ghost', size = 'sm' }: { current?: boolean; variant?: 'ghost' | 'nav'; size?: 'sm' | 'nav' }) {
  return <Button asChild variant={variant} size={size} className={current ? 'bg-hover text-ink' : undefined}>
    <a href={'./' + localFilesHash} aria-current={current ? 'page' : undefined}>
      <Monitor aria-hidden="true"/>
      {desktopSetupLabel}
    </a>
  </Button>;
}

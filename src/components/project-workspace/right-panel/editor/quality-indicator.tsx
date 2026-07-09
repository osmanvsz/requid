import { cn } from '#/lib/utils';
import { CheckCheckIcon } from 'lucide-react';

export default function QualityIndicator({ verified }: { verified: boolean }) {
  return (
    <div
      className={cn(
        'flex size-8 items-center justify-center rounded-full border text-muted-foreground',
        verified ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border/70 bg-muted/70',
      )}
    >
      <CheckCheckIcon className="size-4" />
    </div>
  );
}

import { useState } from 'react';
import { PlusIcon, ChevronDownIcon } from 'lucide-react';
import { cn } from '#/lib/utils';
import { Separator } from '#/components/ui/separator';

interface CollapsibleSectionProps {
  label: string;
  children: React.ReactNode;
  onAdd?: () => void;
  addLabel?: string;
  error?: string;
  defaultOpen?: boolean;
}

export function CollapsibleSection({
  label,
  children,
  onAdd,
  addLabel = 'Agregar',
  error,
  defaultOpen = false,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="flex flex-col">
      <Separator />
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center justify-between py-3 text-sm font-medium text-left hover:text-foreground transition-colors group"
      >
        <span className={cn(error ? 'text-destructive' : 'text-foreground/80 group-hover:text-foreground')}>
          {label}
        </span>
        <div className="flex items-center gap-2">
          {error && <span className="text-xs font-normal text-destructive">{error}</span>}
          <ChevronDownIcon
            className={cn('size-4 text-muted-foreground transition-transform duration-200', open && 'rotate-180')}
          />
        </div>
      </button>

      {open && (
        <div className="flex flex-col gap-3 pb-4">
          {children}
          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              className="flex w-fit items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <PlusIcon className="size-3.5" />
              {addLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

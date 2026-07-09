import { PlusIcon } from 'lucide-react';
import { Field, FieldLabel } from '#/components/ui/field';

interface AddableFieldProps {
  label: string;
  optional?: boolean;
  onAdd: () => void;
  addAriaLabel?: string;
  children?: React.ReactNode;
}

export function AddableField({ label, optional, onAdd, addAriaLabel, children }: AddableFieldProps) {
  return (
    <Field>
      <div className="flex items-center justify-between">
        <FieldLabel>
          {label}
          {optional && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(opcional)</span>}
        </FieldLabel>
        <button
          type="button"
          onClick={onAdd}
          className="flex items-center gap-1 rounded-md p-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label={addAriaLabel ?? `Agregar ${label.toLowerCase()}`}
        >
          <PlusIcon className="size-4" />
        </button>
      </div>
      {children}
    </Field>
  );
}

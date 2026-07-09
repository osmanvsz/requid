import { PlusIcon, XIcon } from 'lucide-react';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '#/components/ui/input-group';

interface DynamicListProps {
  items: { id: string; text: string }[];
  onAdd: () => void;
  onUpdate: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  placeholder?: string;
  addLabel?: string;
  error?: string;
  /** Minimum number of items that must remain; hides X when at this count. Defaults to 1. */
  minItems?: number;
  /** Hide the bottom "add" button (use when the trigger is placed next to the label instead). */
  hideAddButton?: boolean;
}

export function DynamicList({
  items,
  onAdd,
  onUpdate,
  onRemove,
  placeholder = 'Escribe aquí...',
  addLabel = 'Agregar',
  error,
  minItems = 1,
  hideAddButton = false,
}: DynamicListProps) {
  return (
    <div className="flex flex-col gap-2">
      {items.map((item) => (
        <InputGroup key={item.id} className="group">
          <InputGroupInput
            value={item.text}
            onChange={(e) => onUpdate(item.id, e.target.value)}
            placeholder={placeholder}
            aria-invalid={!!error}
          />
          {items.length > minItems && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-xs"
                onClick={() => onRemove(item.id)}
                className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 text-muted-foreground hover:text-destructive transition-opacity"
                aria-label="Eliminar"
              >
                <XIcon className="size-3.5" />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
      ))}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {!hideAddButton && (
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
  );
}

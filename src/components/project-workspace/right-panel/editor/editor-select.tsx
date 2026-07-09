import { Field, FieldLabel } from '#/components/ui/field';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectItem } from '#/components/ui/select';

export default function EditorSelect({
  label,
  value,
  options,
  onValueChange,
  onCloseAutoFocus,
}: {
  label: string;
  value: string;
  options: readonly string[] | Array<{ label: string; value: string }>;
  onValueChange: (value: string) => void;
  onCloseAutoFocus?: () => void;
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Selecciona una opción" />
        </SelectTrigger>
        <SelectContent onCloseAutoFocus={onCloseAutoFocus}>
          <SelectGroup>
            {options.map((option) => {
              const resolvedOption = typeof option === 'string' ? { value: option, label: option } : option;

              return (
                <SelectItem key={resolvedOption.value} value={resolvedOption.value}>
                  {resolvedOption.label}
                </SelectItem>
              );
            })}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
}

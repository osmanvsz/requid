import { Loader2Icon, PlusIcon, XIcon } from 'lucide-react';
import { Button } from '#/components/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel } from '#/components/ui/field';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '#/components/ui/input-group';
import { useCreateProjectStore } from './store';
import { AddableField } from './AddableField';

type Step3UsersRolesProps = {
  isPending: boolean;
  onContinue: () => void;
};

function validate(s: ReturnType<typeof useCreateProjectStore.getState>) {
  const errors: Record<string, string> = {};
  const hasValidRole = s.roles.some((role) => role.name.trim() && role.objective.trim());
  if (!hasValidRole) errors.roles = 'Agrega al menos un rol con nombre y objetivo';
  return errors;
}

export function Step3UsersRoles({ isPending, onContinue }: Step3UsersRolesProps) {
  const {
    roles,
    addRole,
    updateRole,
    removeRole,
    stakeholders,
    addStakeholder,
    updateStakeholder,
    removeStakeholder,
    errors,
    setErrors,
    prevStep,
  } = useCreateProjectStore();

  const isValid = useCreateProjectStore((s) => Object.keys(validate(s)).length === 0);

  function handleContinue() {
    const errs = validate(useCreateProjectStore.getState());
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    onContinue();
  }

  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-lg font-semibold">Usuarios, roles y stakeholders</h2>

      <FieldGroup>
        <Field>
          <FieldLabel>Roles del sistema</FieldLabel>
          <div className="flex flex-col gap-2">
            {roles.map((role) => (
              <div key={role.id} className="flex gap-2">
                <InputGroup className="w-40 shrink-0">
                  <InputGroupInput
                    value={role.name}
                    onChange={(e) => updateRole(role.id, 'name', e.target.value)}
                    placeholder="Nombre"
                    aria-invalid={!!errors.roles}
                    disabled={isPending}
                  />
                </InputGroup>
                <InputGroup className="group flex-1">
                  <InputGroupInput
                    value={role.objective}
                    onChange={(e) => updateRole(role.id, 'objective', e.target.value)}
                    placeholder="Objetivo del rol"
                    aria-invalid={!!errors.roles}
                    disabled={isPending}
                  />
                  {roles.length > 1 && (
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        size="icon-xs"
                        onClick={() => removeRole(role.id)}
                        className="text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 hover:text-destructive"
                        aria-label="Eliminar rol"
                        disabled={isPending}
                      >
                        <XIcon className="size-3.5" />
                      </InputGroupButton>
                    </InputGroupAddon>
                  )}
                </InputGroup>
              </div>
            ))}

            <FieldError>{errors.roles}</FieldError>

            <button
              type="button"
              onClick={addRole}
              className="flex w-fit items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              disabled={isPending}
            >
              <PlusIcon className="size-3.5" />
              Agregar rol
            </button>
          </div>
        </Field>

        <AddableField label="Stakeholders" optional onAdd={addStakeholder} addAriaLabel="Agregar stakeholder">
          <div className="flex flex-col gap-2">
            {stakeholders.map((stakeholder) => (
              <div key={stakeholder.id} className="flex gap-2">
                <InputGroup className="w-40 shrink-0">
                  <InputGroupInput
                    value={stakeholder.name}
                    onChange={(e) => updateStakeholder(stakeholder.id, 'name', e.target.value)}
                    placeholder="Nombre"
                    disabled={isPending}
                  />
                </InputGroup>
                <InputGroup className="group flex-1">
                  <InputGroupInput
                    value={stakeholder.description}
                    onChange={(e) => updateStakeholder(stakeholder.id, 'description', e.target.value)}
                    placeholder="Descripcion (opcional)"
                    disabled={isPending}
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      onClick={() => removeStakeholder(stakeholder.id)}
                      className="text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 hover:text-destructive"
                      aria-label="Eliminar stakeholder"
                      disabled={isPending}
                    >
                      <XIcon className="size-3.5" />
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
              </div>
            ))}
          </div>
        </AddableField>
      </FieldGroup>

      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={prevStep} className="flex-1" disabled={isPending}>
          Atrás
        </Button>
        <Button type="button" onClick={handleContinue} className="flex-1" disabled={!isValid || isPending}>
          {isPending ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              Analizando proyecto...
            </>
          ) : (
            'Continuar'
          )}
        </Button>
      </div>
    </div>
  );
}

import { Button } from '#/components/ui/button';
import { Textarea } from '#/components/ui/textarea';
import { Field, FieldError, FieldGroup, FieldLabel } from '#/components/ui/field';
import { useCreateProjectStore } from './store';
import { DynamicList } from './DynamicList';
import { AddableField } from './AddableField';

function validate(s: ReturnType<typeof useCreateProjectStore.getState>) {
  const errors: Record<string, string> = {};
  if (!s.problemStatement.trim()) errors.problemStatement = 'El problema es requerido';
  if (s.objectives.every((o) => !o.text.trim())) errors.objectives = 'Agrega al menos un objetivo';
  if (s.scopeIncluded.every((i) => !i.text.trim())) errors.scopeIncluded = 'Agrega al menos un elemento';
  return errors;
}

export function Step2Context() {
  const {
    problemStatement,
    setProblemStatement,
    objectives,
    addObjective,
    updateObjective,
    removeObjective,
    scopeIncluded,
    addScopeIncluded,
    updateScopeIncluded,
    removeScopeIncluded,
    scopeExcluded,
    addScopeExcluded,
    updateScopeExcluded,
    removeScopeExcluded,
    assumptions,
    addAssumption,
    updateAssumption,
    removeAssumption,
    dependencies,
    addDependency,
    updateDependency,
    removeDependency,
    restrictions,
    addRestriction,
    updateRestriction,
    removeRestriction,
    errors,
    setErrors,
    nextStep,
    prevStep,
  } = useCreateProjectStore();

  const isValid = useCreateProjectStore((s) => Object.keys(validate(s)).length === 0);

  function handleContinue() {
    const errs = validate(useCreateProjectStore.getState());
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    nextStep();
  }

  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-lg font-semibold">Contexto general</h2>

      <FieldGroup>
        <Field>
          <FieldLabel>Problema que el proyecto resuelve</FieldLabel>
          <Textarea
            value={problemStatement}
            onChange={(e) => setProblemStatement(e.target.value)}
            placeholder="¿Qué problema existe hoy que este sistema resuelve?"
            rows={3}
            aria-invalid={!!errors.problemStatement}
          />
          <FieldError>{errors.problemStatement}</FieldError>
        </Field>

        <Field>
          <FieldLabel>Objetivos del sistema</FieldLabel>
          <DynamicList
            items={objectives}
            onAdd={addObjective}
            onUpdate={updateObjective}
            onRemove={removeObjective}
            placeholder="Permitir acceso seguro"
            addLabel="Agregar objetivo"
            error={errors.objectives}
          />
        </Field>

        <Field>
          <FieldLabel>Alcance incluido</FieldLabel>
          <DynamicList
            items={scopeIncluded}
            onAdd={addScopeIncluded}
            onUpdate={updateScopeIncluded}
            onRemove={removeScopeIncluded}
            placeholder="Gestión de usuarios"
            addLabel="Agregar elemento de alcance"
            error={errors.scopeIncluded}
          />
        </Field>

        <AddableField label="Fuera de alcance" optional onAdd={addScopeExcluded} addAriaLabel="Agregar elemento">
          <DynamicList
            items={scopeExcluded}
            onAdd={addScopeExcluded}
            onUpdate={updateScopeExcluded}
            onRemove={removeScopeExcluded}
            placeholder="Integración con sistemas externos de terceros"
            minItems={0}
            hideAddButton
          />
        </AddableField>

        <AddableField label="Supuestos" optional onAdd={addAssumption} addAriaLabel="Agregar supuesto">
          <DynamicList
            items={assumptions}
            onAdd={addAssumption}
            onUpdate={updateAssumption}
            onRemove={removeAssumption}
            placeholder="El sistema asume que..."
            minItems={0}
            hideAddButton
          />
        </AddableField>

        <AddableField label="Dependencias externas" optional onAdd={addDependency} addAriaLabel="Agregar dependencia">
          <DynamicList
            items={dependencies}
            onAdd={addDependency}
            onUpdate={updateDependency}
            onRemove={removeDependency}
            placeholder="API de terceros, servicio externo..."
            minItems={0}
            hideAddButton
          />
        </AddableField>

        <AddableField label="Restricciones" optional onAdd={addRestriction} addAriaLabel="Agregar restricción">
          <DynamicList
            items={restrictions}
            onAdd={addRestriction}
            onUpdate={updateRestriction}
            onRemove={removeRestriction}
            placeholder="Solo compatible con..."
            minItems={0}
            hideAddButton
          />
        </AddableField>
      </FieldGroup>

      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={prevStep} className="flex-1">
          Atrás
        </Button>
        <Button type="button" onClick={handleContinue} className="flex-1" disabled={!isValid}>
          Continuar
        </Button>
      </div>
    </div>
  );
}

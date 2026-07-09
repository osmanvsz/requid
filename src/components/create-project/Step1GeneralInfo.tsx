import { useRef } from 'react';
import type { ChangeEvent } from 'react';
import { FileTextIcon, Loader2Icon, RefreshCwIcon, UploadIcon, XIcon } from 'lucide-react';
import { Button } from '#/components/ui/button';
import { Input } from '#/components/ui/input';
import { Textarea } from '#/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '#/components/ui/select';
import { Field, FieldError, FieldGroup, FieldLabel } from '#/components/ui/field';
import { Separator } from '#/components/ui/separator';
import { useCreateProjectStore } from './store';
import type { LanguageOption, ProjectTypeOption } from './types';

type Step1GeneralInfoProps = {
  languages: LanguageOption[];
  projectTypes: ProjectTypeOption[];
  isCatalogsLoading: boolean;
  isCatalogsError: boolean;
  onRetry: () => void;
};

function validate(s: ReturnType<typeof useCreateProjectStore.getState>) {
  const errors: Record<string, string> = {};
  if (!s.name.trim()) errors.name = 'El nombre del proyecto es requerido';
  if (!s.projectTypeId) errors.projectTypeId = 'Requerido';
  if (!s.languageId) errors.languageId = 'Requerido';
  if (!s.description.trim()) errors.description = 'La descripcion es requerida';
  return errors;
}

export function Step1GeneralInfo({
  languages,
  projectTypes,
  isCatalogsLoading,
  isCatalogsError,
  onRetry,
}: Step1GeneralInfoProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    name,
    setName,
    projectTypeId,
    setProjectTypeId,
    languageId,
    setLanguageId,
    description,
    setDescription,
    importFile,
    setImportFile,
    errors,
    setErrors,
    nextStep,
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

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setImportFile(e.target.files?.[0] ?? null);
  }

  function clearFile() {
    setImportFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-lg font-semibold">Nuevo Proyecto</h2>

      <FieldGroup>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <Field className="flex-1">
            <FieldLabel>Nombre del proyecto</FieldLabel>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mi proyecto"
              aria-invalid={!!errors.name}
            />
            <FieldError>{errors.name}</FieldError>
          </Field>

          <Field className="w-full sm:w-48">
            <FieldLabel>Tipo de proyecto</FieldLabel>
            <Select
              value={projectTypeId}
              onValueChange={setProjectTypeId}
              disabled={isCatalogsLoading || isCatalogsError}
            >
              <SelectTrigger aria-invalid={!!errors.projectTypeId} className="w-full">
                <SelectValue placeholder={isCatalogsLoading ? 'Cargando...' : 'Tipo'} />
              </SelectTrigger>
              <SelectContent>
                {projectTypes.map((projectType) => (
                  <SelectItem key={projectType.id} value={projectType.id}>
                    {projectType.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError>{errors.projectTypeId}</FieldError>
          </Field>

          <Field className="w-full sm:w-40">
            <FieldLabel>Idioma</FieldLabel>
            <Select value={languageId} onValueChange={setLanguageId} disabled={isCatalogsLoading || isCatalogsError}>
              <SelectTrigger aria-invalid={!!errors.languageId} className="w-full">
                <SelectValue placeholder={isCatalogsLoading ? 'Cargando...' : 'Idioma'} />
              </SelectTrigger>
              <SelectContent>
                {languages.map((language) => (
                  <SelectItem key={language.id} value={language.id}>
                    {language.nativeName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError>{errors.languageId}</FieldError>
          </Field>
        </div>

        {isCatalogsLoading ? (
          <div className="flex items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" />
            Cargando catálogos de creación...
          </div>
        ) : isCatalogsError ? (
          <div className="flex items-center justify-between gap-3 rounded-md border border-dashed px-3 py-2 text-sm">
            <span className="text-muted-foreground">No se pudieron cargar los catálogos.</span>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              <RefreshCwIcon className="size-4" />
              Reintentar
            </Button>
          </div>
        ) : null}

        <Field>
          <FieldLabel>Descripción breve</FieldLabel>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="¿De qué trata este proyecto?"
            rows={3}
            aria-invalid={!!errors.description}
          />
          <FieldError>{errors.description}</FieldError>
        </Field>
      </FieldGroup>

      <Separator />

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Importar</p>
        {importFile ? (
          <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
            <FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
            <span className="flex-1 truncate">{importFile.name}</span>
            <button
              type="button"
              onClick={clearFile}
              className="text-muted-foreground transition-colors hover:text-destructive"
            >
              <XIcon className="size-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              <UploadIcon className="size-4" />
              Importar PDF
            </Button>
            <p className="text-xs text-muted-foreground">
              Importa un documento con información del proyecto (opcional).
            </p>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf"
          className="sr-only"
          onChange={handleFileChange}
        />
      </div>

      <Button onClick={handleContinue} className="w-full" disabled={!isValid || isCatalogsLoading || isCatalogsError}>
        Continuar
      </Button>
    </div>
  );
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import { Link2Icon, PlusIcon, Trash2Icon } from 'lucide-react';

import { Badge } from '#/components/ui/badge';
import { Button } from '#/components/ui/button';
import { Field, FieldGroup, FieldLabel, FieldTitle } from '#/components/ui/field';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '#/components/ui/select';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '#/components/ui/sheet';
import { Separator } from '#/components/ui/separator';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import {
  useCreateRequirementRelationMutation,
  useDeleteRequirementRelationMutation,
} from '#/hooks/project-workspace/use-workspace-persistence';
import {
  requirementRelationTypeCodeToLabel,
  requirementRelationTypeOptions,
  isSymmetricRequirementRelationType,
} from '#/lib/requirements';
import type { ProjectRequirementRecord, ProjectWorkspaceData, RequirementRelationType } from './types';

const noneValue = 'none';

function requirementOptionLabel(requirement: ProjectRequirementRecord) {
  return `${requirement.code} - ${requirement.title}`;
}

function getRequirementOriginValue(requirement: ProjectRequirementRecord) {
  if (requirement.derivedFromBusinessRequirementId) {
    return `business:${requirement.derivedFromBusinessRequirementId}`;
  }

  if (requirement.parentRequirementId) {
    return `requirement:${requirement.parentRequirementId}`;
  }

  return noneValue;
}

function getRequirementOriginPatch(value: string) {
  if (value === noneValue) {
    return {
      derivedFromBusinessRequirementId: null,
      parentRequirementId: null,
    };
  }

  const [kind, id] = value.split(':');

  if (kind === 'business' && id) {
    return {
      derivedFromBusinessRequirementId: id,
      parentRequirementId: null,
    };
  }

  if (kind === 'requirement' && id) {
    return {
      derivedFromBusinessRequirementId: null,
      parentRequirementId: id,
    };
  }

  return {
    derivedFromBusinessRequirementId: null,
    parentRequirementId: null,
  };
}

export function getRequirementOriginLabel(workspace: ProjectWorkspaceData, requirement: ProjectRequirementRecord) {
  if (requirement.derivedFromBusinessRequirementId) {
    const businessRequirementsById = workspace.businessRequirementsById as Partial<
      typeof workspace.businessRequirementsById
    >;
    const businessRequirement = businessRequirementsById[requirement.derivedFromBusinessRequirementId];
    return businessRequirement ? `${businessRequirement.code} - ${businessRequirement.title}` : null;
  }

  if (requirement.parentRequirementId) {
    const requirementsById = workspace.requirementsById as Partial<typeof workspace.requirementsById>;
    const parentRequirement = requirementsById[requirement.parentRequirementId];
    return parentRequirement ? requirementOptionLabel(parentRequirement) : null;
  }

  return null;
}

export function RequirementOriginSelect({
  requirement,
  onChange,
  onCloseAutoFocus,
}: {
  requirement: ProjectRequirementRecord;
  onChange: (patch: Pick<ProjectRequirementRecord, 'derivedFromBusinessRequirementId' | 'parentRequirementId'>) => void;
  onCloseAutoFocus?: () => void;
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const requirementOptions = Object.values(workspace.requirementsById)
    .filter((item) => item.id !== requirement.id)
    .sort((left, right) => left.code.localeCompare(right.code, 'es-MX'));

  return (
    <Field>
      <FieldLabel>Deriva de</FieldLabel>
      <Select
        value={getRequirementOriginValue(requirement)}
        onValueChange={(value) => onChange(getRequirementOriginPatch(value))}
      >
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Selecciona un origen" />
        </SelectTrigger>
        <SelectContent onCloseAutoFocus={onCloseAutoFocus}>
          <SelectGroup>
            <SelectItem value={noneValue}>Sin origen</SelectItem>
          </SelectGroup>
          {workspace.businessRequirementOrder.length > 0 ? (
            <SelectGroup>
              {workspace.businessRequirementOrder.map((id) => {
                const businessRequirement = workspace.businessRequirementsById[id];

                return (
                  <SelectItem key={id} value={`business:${id}`}>
                    {businessRequirement.code} - {businessRequirement.title ?? 'Sin titulo'}
                  </SelectItem>
                );
              })}
            </SelectGroup>
          ) : null}
          {requirementOptions.length > 0 ? (
            <SelectGroup>
              {requirementOptions.map((option) => (
                <SelectItem key={option.id} value={`requirement:${option.id}`}>
                  {requirementOptionLabel(option)}
                </SelectItem>
              ))}
            </SelectGroup>
          ) : null}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function RequirementRelationsSection({
  requirementId,
  presentation = 'inline',
}: {
  requirementId: string;
  presentation?: 'inline' | 'overlay';
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const requirement = workspace.requirementsById[requirementId];
  const createRelationMutation = useCreateRequirementRelationMutation(workspace.project.id);
  const deleteRelationMutation = useDeleteRequirementRelationMutation(workspace.project.id);
  const [relationsSheetOpen, setRelationsSheetOpen] = useState(false);
  const [typeDraft, setTypeDraft] = useState<RequirementRelationType>('RELATES_TO');
  const [targetRequirementId, setTargetRequirementId] = useState(noneValue);
  const existingRelationKeys = useMemo(
    () =>
      new Set(
        requirement.relations
          .filter((relation) => relation.direction === 'outgoing' || isSymmetricRequirementRelationType(relation.type))
          .map((relation) => `${relation.type}:${relation.relatedRequirementId}`),
      ),
    [requirement.relations],
  );
  const targetOptions = useMemo(() => {
    return Object.values(workspace.requirementsById)
      .filter((item) => item.id !== requirement.id)
      .filter((item) => !existingRelationKeys.has(`${typeDraft}:${item.id}`))
      .sort((left, right) => left.code.localeCompare(right.code, 'es-MX'));
  }, [workspace.requirementsById, requirement, typeDraft, existingRelationKeys]);

  useEffect(() => {
    if (presentation === 'overlay') {
      setRelationsSheetOpen(false);
    }
  }, [requirementId, presentation]);

  function handleCreateRelation() {
    if (targetRequirementId === noneValue) {
      return;
    }

    createRelationMutation.mutate(
      {
        sourceRequirementId: requirement.id,
        targetRequirementId,
        type: typeDraft,
      },
      {
        onSuccess: () => setTargetRequirementId(noneValue),
      },
    );
  }

  const relationCount = requirement.relations.length;

  const relationsListAndForm = (
    <>
      <div className="flex flex-col gap-3">
        {relationCount === 0 ? (
          <div className="rounded-md border border-dashed border-border/70 px-3 py-3 text-sm text-muted-foreground">
            Sin relaciones registradas.
          </div>
        ) : (
          requirement.relations.map((relation) => (
            <div key={relation.id} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex min-w-0 items-center gap-2">
                  <Badge variant="outline">{requirementRelationTypeCodeToLabel(relation.type)}</Badge>
                  <span className="truncate text-sm font-medium">
                    {relation.relatedRequirementCode ?? 'RQ'} - {relation.relatedRequirementTitle ?? 'Sin titulo'}
                  </span>
                </div>
                <span className="text-xs text-muted-foreground">
                  {relation.direction === 'outgoing' ? 'Desde este requerimiento' : 'Hacia este requerimiento'}
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon-xs"
                disabled={deleteRelationMutation.isPending}
                onClick={() => deleteRelationMutation.mutate(relation.id)}
              >
                <Trash2Icon data-icon="inline-start" />
              </Button>
            </div>
          ))
        )}
      </div>

      <Separator />

      <FieldGroup className="gap-3">
        <Field>
          <FieldLabel>Tipo</FieldLabel>
          <Select value={typeDraft} onValueChange={(value) => setTypeDraft(value as RequirementRelationType)}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Tipo de relacion" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {requirementRelationTypeOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel>Requerimiento</FieldLabel>
          <Select value={targetRequirementId} onValueChange={setTargetRequirementId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Selecciona un requerimiento" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value={noneValue}>Selecciona un requerimiento</SelectItem>
                {targetOptions.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {requirementOptionLabel(option)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>

        <Button
          variant="outline"
          size="sm"
          disabled={targetRequirementId === noneValue || createRelationMutation.isPending}
          onClick={handleCreateRelation}
        >
          <PlusIcon data-icon="inline-start" />
          Agregar relacion
        </Button>
      </FieldGroup>
    </>
  );

  if (presentation === 'overlay') {
    return (
      <>
        <FieldGroup>
          <Field orientation="horizontal">
            <FieldTitle>Relaciones</FieldTitle>
            <span className="text-sm text-muted-foreground">{relationCount}</span>
          </Field>

          <Button variant="outline" onClick={() => setRelationsSheetOpen(true)}>
            Ver relaciones
          </Button>
        </FieldGroup>

        <Sheet open={relationsSheetOpen} onOpenChange={setRelationsSheetOpen}>
          <SheetContent side="right" className="flex h-full min-h-0 w-full flex-col gap-0 border-l p-0 sm:max-w-md">
            <SheetHeader className="shrink-0 space-y-1 border-b px-4 py-4 text-left">
              <SheetTitle className="text-lg">Relaciones</SheetTitle>
              <SheetDescription>
                Vínculos con otros requerimientos para{' '}
                <span className="font-medium text-foreground">{requirement.code}</span>.
              </SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">{relationsListAndForm}</div>

            <SheetFooter className="shrink-0 border-t bg-muted/20 px-4 py-4 sm:flex-row sm:justify-end">
              <SheetClose asChild>
                <Button type="button" variant="secondary" className="w-full sm:w-auto">
                  Cerrar
                </Button>
              </SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return (
    <FieldGroup className="gap-4">
      <Field>
        <FieldTitle>Relaciones</FieldTitle>
      </Field>

      {relationsListAndForm}
    </FieldGroup>
  );
}

export function RequirementRelationsBadge({ requirement }: { requirement: ProjectRequirementRecord }) {
  if (requirement.relations.length === 0) {
    return null;
  }

  return (
    <Badge variant="outline">
      <Link2Icon data-icon="inline-start" />
      Relaciones: {requirement.relations.length}
    </Badge>
  );
}

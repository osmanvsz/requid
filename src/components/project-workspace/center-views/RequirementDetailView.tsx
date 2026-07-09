import { ArrowLeftIcon, LoaderCircleIcon, PlusIcon, Trash2Icon } from 'lucide-react';

import { Badge } from '#/components/ui/badge';
import { Button } from '#/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card';
import { ScrollArea } from '#/components/ui/scroll-area';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '#/components/ui/select';
import { Separator } from '#/components/ui/separator';
import { Table, TableBody, TableCell, TableRow } from '#/components/ui/table';
import { Textarea } from '#/components/ui/textarea';

import {
  useCreateRequirementAcceptanceCriterionMutation,
  useDeleteRequirementAcceptanceCriterionMutation,
  useDeleteProjectRequirementMutation,
} from '#/hooks/project-workspace/use-workspace-persistence';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import { useWorkspaceSync, workspaceSyncKeys } from '#/hooks/project-workspace/use-workspace-sync';
import {
  requirementDifficultyOptions,
  requirementLevelOptions,
  requirementPriorityOptions,
  requirementRiskOptions,
  requirementStatusOptions,
  requirementTypeOptions,
} from '../utils';
import { RequirementQualityAnalysisPanel } from '../RequirementQualityAnalysisPanel';
import { RequirementRelationsSection } from '../RequirementTraceability';

export default function RequirementDetailView({ requirementId }: { requirementId: string }) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const closeRequirementDetail = useProjectWorkspaceStore((state) => state.closeRequirementDetail);
  const updateRequirement = useProjectWorkspaceStore((state) => state.updateRequirement);
  const updateAcceptanceCriterion = useProjectWorkspaceStore((state) => state.updateAcceptanceCriterion);
  const createAcceptanceCriterionMutation = useCreateRequirementAcceptanceCriterionMutation(workspace.project.id);
  const deleteAcceptanceCriterionMutation = useDeleteRequirementAcceptanceCriterionMutation(workspace.project.id);
  const deleteRequirementMutation = useDeleteProjectRequirementMutation(workspace.project.id);
  const { enqueueChange, flushEntity, getEntityState } = useWorkspaceSync();
  const requirement = workspace.requirementsById[requirementId];
  const requirementSyncKey = workspaceSyncKeys.requirement(requirement.id);
  const requirementSyncState = getEntityState(requirementSyncKey);
  const queueRequirementUpdate = (nextRequirement: typeof requirement) => {
    enqueueChange({
      entityKey: requirementSyncKey,
      scope: 'modules',
      operation: {
        type: 'requirement.update',
        requirementId: nextRequirement.id,
        baseVersion: nextRequirement.version,
        input: {
          title: nextRequirement.title,
          text: nextRequirement.text,
          type: nextRequirement.type,
          level: nextRequirement.level,
          priority: nextRequirement.priority,
          risk: nextRequirement.risk,
          difficulty: nextRequirement.difficulty,
          status: nextRequirement.status,
          derivedFromBusinessRequirementId: nextRequirement.derivedFromBusinessRequirementId,
          parentRequirementId: nextRequirement.parentRequirementId,
          justification: nextRequirement.justification,
        },
      },
    });
  };
  const patchRequirement = (patch: Partial<typeof requirement>) => {
    const nextRequirement = {
      ...requirement,
      ...patch,
    };
    updateRequirement(requirement.id, patch);
    queueRequirementUpdate(nextRequirement);
  };
  const queueCriterionUpdate = (criterionId: string, text: string) => {
    enqueueChange({
      entityKey: workspaceSyncKeys.acceptanceCriterion(criterionId),
      scope: 'modules',
      operation: {
        type: 'acceptanceCriterion.update',
        requirementId: requirement.id,
        criterionId,
        text,
      },
    });
  };
  const flushRequirement = () => {
    void flushEntity(requirementSyncKey);
  };
  const flushCriterion = (criterionId: string) => {
    void flushEntity(workspaceSyncKeys.acceptanceCriterion(criterionId));
  };
  const handleDeleteCriterion = (criterionId: string, criterionCode: string) => {
    if (!window.confirm(`Â¿Eliminar el criterio ${criterionCode}?`)) {
      return;
    }

    void flushEntity(workspaceSyncKeys.acceptanceCriterion(criterionId)).finally(() => {
      deleteAcceptanceCriterionMutation.mutate({
        requirementId: requirement.id,
        criterionId,
      });
    });
  };

  const handleDelete = () => {
    if (!window.confirm(`¿Eliminar el requerimiento ${requirement.code}?`)) {
      return;
    }

    deleteRequirementMutation.mutate(requirement.id);
  };

  return (
    <ScrollArea className="h-full">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-10 py-10">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="sm" onClick={closeRequirementDetail}>
            <ArrowLeftIcon data-icon="inline-start" />
            Volver al módulo
          </Button>
          <Badge variant="outline">{requirement.code}</Badge>
          <Badge variant="outline" className="gap-1">
            {requirementSyncState.status === 'saving' ? (
              <LoaderCircleIcon className="size-3 animate-spin" />
            ) : null}
            {requirementSyncState.status === 'saving'
              ? 'Guardando...'
              : requirementSyncState.status === 'saved'
                ? 'Guardado'
                : requirementSyncState.status === 'dirty'
                  ? 'Pendiente'
                  : requirementSyncState.status === 'error' || requirementSyncState.status === 'conflict'
                    ? 'Error al guardar'
                    : 'Sin cambios'}
          </Badge>
          <Button variant="destructive" size="sm" disabled={deleteRequirementMutation.isPending} onClick={handleDelete}>
            <Trash2Icon data-icon="inline-start" />
            Eliminar
          </Button>
        </div>

        <div className="flex flex-col gap-4">
          <h1 className="text-5xl font-semibold tracking-tight">{requirement.code}</h1>
          <Textarea
            rows={4}
            value={requirement.text}
            onChange={(event) => patchRequirement({ text: event.target.value })}
            onBlur={() => flushRequirement()}
            className="max-w-4xl text-lg leading-8"
          />
        </div>

        <Table>
          <TableBody>
            <TableRow>
              <TableCell className="w-52 text-muted-foreground">Título</TableCell>
              <TableCell>
                <Textarea
                  rows={2}
                  value={requirement.title}
                  onChange={(event) => patchRequirement({ title: event.target.value })}
                  onBlur={() => flushRequirement()}
                />
              </TableCell>
            </TableRow>
            <RequirementSelectRow
              label="Tipo"
              value={requirement.type}
              options={requirementTypeOptions}
              onValueChange={(value) => patchRequirement({ type: value as typeof requirement.type })}
              onCloseAutoFocus={() => flushRequirement()}
            />
            <RequirementSelectRow
              label="Nivel"
              value={requirement.level}
              options={requirementLevelOptions}
              onValueChange={(value) => patchRequirement({ level: value as typeof requirement.level })}
              onCloseAutoFocus={() => flushRequirement()}
            />
            <RequirementSelectRow
              label="Prioridad"
              value={requirement.priority}
              options={requirementPriorityOptions}
              onValueChange={(value) => patchRequirement({ priority: value as typeof requirement.priority })}
              onCloseAutoFocus={() => flushRequirement()}
            />
            <RequirementSelectRow
              label="Riesgo"
              value={requirement.risk}
              options={requirementRiskOptions}
              onValueChange={(value) => patchRequirement({ risk: value as typeof requirement.risk })}
              onCloseAutoFocus={() => flushRequirement()}
            />
            <RequirementSelectRow
              label="Dificultad"
              value={requirement.difficulty}
              options={requirementDifficultyOptions}
              onValueChange={(value) => patchRequirement({ difficulty: value as typeof requirement.difficulty })}
              onCloseAutoFocus={() => flushRequirement()}
            />
            <RequirementSelectRow
              label="Estado"
              value={requirement.status}
              options={requirementStatusOptions}
              onValueChange={(value) => patchRequirement({ status: value as typeof requirement.status })}
              onCloseAutoFocus={() => flushRequirement()}
            />
            <TableRow>
              <TableCell className="text-muted-foreground">Deriva de</TableCell>
              <TableCell>
                <Select
                  value={
                    requirement.derivedFromBusinessRequirementId
                      ? `business:${requirement.derivedFromBusinessRequirementId}`
                      : requirement.parentRequirementId
                        ? `requirement:${requirement.parentRequirementId}`
                        : 'none'
                  }
                  onValueChange={(value) => {
                    const [kind, id] = value.split(':');
                    patchRequirement({
                      derivedFromBusinessRequirementId: kind === 'business' && id ? id : null,
                      parentRequirementId: kind === 'requirement' && id ? id : null,
                    });
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecciona una relación" />
                  </SelectTrigger>
                  <SelectContent onCloseAutoFocus={() => flushRequirement()}>
                    <SelectGroup>
                      <SelectItem value="none">Sin relación</SelectItem>
                      {workspace.businessRequirementOrder.map((id) => (
                        <SelectItem key={id} value={`business:${id}`}>
                          {workspace.businessRequirementsById[id].code} - {workspace.businessRequirementsById[id].title}
                        </SelectItem>
                      ))}
                      {Object.values(workspace.requirementsById)
                        .filter((item) => item.id !== requirement.id)
                        .sort((left, right) => left.code.localeCompare(right.code, 'es-MX'))
                        .map((item) => (
                          <SelectItem key={item.id} value={`requirement:${item.id}`}>
                            {item.code} - {item.title}
                          </SelectItem>
                        ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground">Hijos</TableCell>
              <TableCell>{requirement.childRequirementIds.length}</TableCell>
            </TableRow>
          </TableBody>
        </Table>

        <Separator />

        <RequirementRelationsSection requirementId={requirement.id} />

        <Separator />

        <RequirementQualityAnalysisPanel requirementId={requirement.id} />

        <Separator />

        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-3xl font-semibold tracking-tight">Criterios de aceptación</h2>
            <Button
              variant="outline"
              onClick={() => createAcceptanceCriterionMutation.mutate(requirement.id)}
              disabled={createAcceptanceCriterionMutation.isPending}
            >
              <PlusIcon data-icon="inline-start" />
              Agregar
            </Button>
          </div>
          <div className="flex flex-col gap-4">
            {requirement.acceptanceCriteria.map((criterion) => (
              <Card key={criterion.id}>
                <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
                  <CardTitle className="text-lg">{criterion.code}</CardTitle>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-destructive"
                    disabled={deleteAcceptanceCriterionMutation.isPending}
                    onClick={() => handleDeleteCriterion(criterion.id, criterion.code)}
                    aria-label={`Eliminar criterio ${criterion.code}`}
                  >
                    <Trash2Icon className="size-4" />
                  </Button>
                </CardHeader>
                <CardContent>
                  <Textarea
                    rows={4}
                    value={criterion.text}
                    onChange={(event) => {
                      updateAcceptanceCriterion(requirement.id, criterion.id, event.target.value);
                      queueCriterionUpdate(criterion.id, event.target.value);
                    }}
                    onBlur={() => flushCriterion(criterion.id)}
                  />
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-3xl font-semibold tracking-tight">Justificación</h2>
          <Textarea
            rows={8}
            value={requirement.justification}
            onChange={(event) =>
              patchRequirement({
                justification: event.target.value,
              })
            }
            onBlur={() => flushRequirement()}
            className="leading-8"
          />
        </section>
      </div>
    </ScrollArea>
  );
}

function RequirementSelectRow({
  label,
  value,
  options,
  onValueChange,
  onCloseAutoFocus,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onValueChange: (value: string) => void;
  onCloseAutoFocus?: () => void;
}) {
  return (
    <TableRow>
      <TableCell className="text-muted-foreground">{label}</TableCell>
      <TableCell>
        <Select value={value} onValueChange={onValueChange}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Selecciona una opción" />
          </SelectTrigger>
          <SelectContent onCloseAutoFocus={onCloseAutoFocus}>
            <SelectGroup>
              {options.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </TableCell>
    </TableRow>
  );
}

'use client';

import { useState } from 'react';
import { PlusIcon, SparklesIcon, Trash2Icon } from 'lucide-react';

import { Button } from '#/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog';
import { Input } from '#/components/ui/input';
import { Textarea } from '#/components/ui/textarea';
import {
  useApplyRequirementCorrectionMutation,
  useSuggestRequirementCorrectionMutation,
} from '#/hooks/project-workspace/use-workspace-persistence';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';

type CorrectionDraft = {
  summary: string;
  title: string | null;
  description: string;
  justification: string;
  acceptanceCriteriaChanges: AcceptanceCriterionChangeDraft[];
};

type AcceptanceCriterionChangeDraft = {
  action: 'create' | 'update' | 'delete';
  criterionId: string | null;
  text: string;
  reason: string | null;
};

export function RequirementQualityCorrectionDialog({
  requirementId,
  buttonClassName,
  buttonSize = 'sm',
  buttonVariant = 'outline',
}: {
  requirementId: string;
  buttonClassName?: string;
  buttonSize?: 'default' | 'sm' | 'lg' | 'icon' | 'xs';
  buttonVariant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const requirement = workspace.requirementsById[requirementId];
  const suggestCorrectionMutation = useSuggestRequirementCorrectionMutation(workspace.project.id);
  const applyCorrectionMutation = useApplyRequirementCorrectionMutation(workspace.project.id);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState<CorrectionDraft | null>(null);
  const hasQualityAnalysis = Boolean(requirement.qualityAnalysis);

  const requestSuggestion = () => {
    if (!hasQualityAnalysis) {
      return;
    }

    suggestCorrectionMutation.mutate(requirementId, {
      onSuccess: (suggestion) => {
        setDraft({
          summary: suggestion.summary,
          title: suggestion.title,
          description: suggestion.description,
          justification: suggestion.justification,
          acceptanceCriteriaChanges: suggestion.acceptanceCriteriaChanges.map((change) => ({
            action: change.action,
            criterionId: resolveLocalCriterionId(requirement, change.criterionId),
            text: change.text ?? '',
            reason: change.reason,
          })),
        });
        setDialogOpen(true);
      },
    });
  };

  const updateCriterionChange = (index: number, patch: Partial<AcceptanceCriterionChangeDraft>) => {
    if (!draft) {
      return;
    }
    setDraft({
      ...draft,
      acceptanceCriteriaChanges: draft.acceptanceCriteriaChanges.map((change, changeIndex) =>
        changeIndex === index ? { ...change, ...patch } : change,
      ),
    });
  };

  const removeCriterionChange = (index: number) => {
    if (!draft) {
      return;
    }
    setDraft({
      ...draft,
      acceptanceCriteriaChanges: draft.acceptanceCriteriaChanges.filter((_, changeIndex) => changeIndex !== index),
    });
  };

  const addCriterion = () => {
    if (!draft) {
      return;
    }
    setDraft({
      ...draft,
      acceptanceCriteriaChanges: [
        ...draft.acceptanceCriteriaChanges,
        { action: 'create', criterionId: null, text: '', reason: null },
      ],
    });
  };

  const applyCorrection = () => {
    if (!draft) {
      return;
    }

    applyCorrectionMutation.mutate(
      {
        requirementId,
        baseVersion: requirement.version,
        title: draft.title?.trim() || null,
        description: draft.description,
        justification: draft.justification,
        acceptanceCriteriaChanges: draft.acceptanceCriteriaChanges
          .map((change) => ({
            action: change.action,
            criterionId: change.criterionId,
            text: change.action === 'delete' ? null : change.text.trim(),
          }))
          .filter((change) => change.action === 'delete' || Boolean(change.text)),
      },
      {
        onSuccess: () => {
          setDialogOpen(false);
          setDraft(null);
        },
      },
    );
  };

  return (
    <>
      <Button
        variant={buttonVariant}
        size={buttonSize}
        className={buttonClassName}
        onClick={requestSuggestion}
        disabled={!hasQualityAnalysis || suggestCorrectionMutation.isPending || applyCorrectionMutation.isPending}
        title={!hasQualityAnalysis ? 'Evalúa el requerimiento antes de corregirlo con IA.' : undefined}
      >
        <SparklesIcon data-icon="inline-start" />
        {suggestCorrectionMutation.isPending ? 'Generando...' : 'Corregir con IA'}
      </Button>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setDraft(null);
          }
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Corrección propuesta</DialogTitle>
            <DialogDescription>Revisa y ajusta la propuesta antes de aplicarla a {requirement.code}.</DialogDescription>
          </DialogHeader>

          {draft ? (
            <div className="grid gap-4">
              <div className="rounded-md border border-border/70 bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
                {draft.summary}
              </div>

              <div className="grid gap-2">
                <label className="text-sm font-medium">Título</label>
                <Input
                  value={draft.title ?? ''}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                  placeholder="Opcional"
                />
              </div>

              <div className="grid gap-2">
                <label className="text-sm font-medium">Descripción</label>
                <Textarea
                  rows={6}
                  value={draft.description}
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                />
              </div>

              <div className="grid gap-2">
                <label className="text-sm font-medium">Justificación del requerimiento</label>
                <Textarea
                  rows={4}
                  value={draft.justification}
                  onChange={(event) => setDraft({ ...draft, justification: event.target.value })}
                />
              </div>

              <div className="grid gap-3">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-sm font-medium">Cambios en criterios de aceptación</label>
                  <Button type="button" variant="ghost" size="xs" onClick={addCriterion}>
                    <PlusIcon data-icon="inline-start" />
                    Crear criterio
                  </Button>
                </div>
                {draft.acceptanceCriteriaChanges.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border/70 px-3 py-3 text-sm text-muted-foreground">
                    No se propusieron cambios en criterios.
                  </div>
                ) : null}
                {draft.acceptanceCriteriaChanges.map((change, index) => {
                  const currentCriterion = change.criterionId
                    ? requirement.acceptanceCriteria.find((criterion) => criterion.id === change.criterionId)
                    : null;

                  return (
                    <div
                      key={`${change.action}-${change.criterionId ?? index}`}
                      className="grid gap-2 rounded-md border p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium">{getCriterionChangeLabel(change.action)}</div>
                          <div className="mt-1 text-xs text-muted-foreground">
                            {currentCriterion ? `${currentCriterion.code}: ${currentCriterion.text}` : 'Nuevo criterio'}
                          </div>
                        </div>
                        <Button type="button" variant="ghost" size="icon" onClick={() => removeCriterionChange(index)}>
                          <Trash2Icon className="size-4" />
                        </Button>
                      </div>

                      {change.reason ? (
                        <p className="text-xs leading-5 text-muted-foreground">{change.reason}</p>
                      ) : null}

                      {change.action === 'delete' ? (
                        <div className="rounded-md border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                          Se eliminará este criterio.
                        </div>
                      ) : (
                        <Textarea
                          rows={3}
                          value={change.text}
                          onChange={(event) => updateCriterionChange(index, { text: event.target.value })}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={applyCorrectionMutation.isPending}>
              Cancelar
            </Button>
            <Button
              onClick={applyCorrection}
              disabled={!draft || applyCorrectionMutation.isPending || draft.description.trim().length === 0}
            >
              Aplicar corrección
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function resolveLocalCriterionId(
  requirement: { acceptanceCriteria: Array<{ id: string; code: string }> },
  criterionId: string | null,
) {
  if (!criterionId) {
    return null;
  }

  const criterion = requirement.acceptanceCriteria.find(
    (item) => item.id === criterionId || item.code.toLowerCase() === criterionId.toLowerCase(),
  );

  return criterion?.id ?? criterionId;
}

function getCriterionChangeLabel(action: AcceptanceCriterionChangeDraft['action']) {
  switch (action) {
    case 'create':
      return 'Crear criterio';
    case 'update':
      return 'Editar criterio';
    case 'delete':
      return 'Eliminar criterio';
    default:
      return action;
  }
}

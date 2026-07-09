'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangleIcon,
  BarChart3Icon,
  CheckCircle2Icon,
  EyeIcon,
  LoaderCircleIcon,
  RefreshCcwIcon,
  XCircleIcon,
} from 'lucide-react';

import { Badge } from '#/components/ui/badge';
import { Button } from '#/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '#/components/ui/dialog';
import { Progress } from '#/components/ui/progress';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import { useReevaluateProjectRequirementSetQualityMutation } from '#/hooks/project-workspace/use-workspace-persistence';
import { useWorkspaceSync } from '#/hooks/project-workspace/use-workspace-sync';
import { cn } from '#/lib/utils';
import type {
  ProjectRequirementSetQualityRecord,
  RequirementSetQualityAttributeName,
  RequirementSetQualityScope,
} from './types';

function getScopeKey(scope: RequirementSetQualityScope) {
  if (scope.scopeType === 'MODULE') {
    return `MODULE:${scope.moduleId}`;
  }

  return scope.scopeType;
}

function getRequirementSetQualityAttributeLabel(attribute: RequirementSetQualityAttributeName) {
  switch (attribute) {
    case 'COMPLETE':
      return 'Completo';
    case 'CONSISTENT':
      return 'Consistente';
    case 'FEASIBLE':
      return 'Factible';
    case 'COMPREHENSIBLE':
      return 'Comprensible';
    case 'ABLE_TO_BE_VALIDATED':
      return 'Validable';
    default:
      return attribute;
  }
}

function getRequirementSetStatusLabel(analysis: ProjectRequirementSetQualityRecord | null) {
  if (!analysis) {
    return 'Sin evaluacion';
  }

  if (analysis.status === 'FAILED') {
    return 'Error';
  }

  if (analysis.isPassing) {
    return 'Aprobado';
  }

  return 'Con observaciones';
}

function formatQualityScore(score: number | null) {
  if (score === null) {
    return 'N/A';
  }

  return Number.isInteger(score) ? `${score}/5` : `${score.toFixed(1)}/5`;
}

function formatUpdatedAt(value: string | null | undefined) {
  if (!value) {
    return 'Sin fecha';
  }

  return new Intl.DateTimeFormat(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function getScoreToneClassName(score: number) {
  if (score <= 2) {
    return 'text-destructive';
  }
  if (score === 3) {
    return 'text-amber-600 dark:text-amber-300';
  }
  return 'text-foreground';
}

export function RequirementSetQualityDialog({
  scope,
  label = 'Calidad del conjunto',
  size = 'default',
}: {
  scope: RequirementSetQualityScope;
  label?: string;
  size?: 'default' | 'xs' | 'icon';
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const { flushAll } = useWorkspaceSync();
  const reevaluateSetMutation = useReevaluateProjectRequirementSetQualityMutation(workspace.project.id);
  const [activeScope, setActiveScope] = useState<RequirementSetQualityScope>(scope);
  const [isPreparingEvaluation, setIsPreparingEvaluation] = useState(false);
  const analysis = workspace.requirementSetQualityAnalysesByScopeKey[getScopeKey(activeScope)] ?? null;
  const projectAnalysis = workspace.requirementSetQualityAnalysesByScopeKey.PROJECT ?? null;
  const score = analysis?.overallScore ?? null;
  const progressValue = score ? (score / 5) * 100 : 0;
  const statusLabel = getRequirementSetStatusLabel(analysis);
  const failedAttributes = analysis?.attributes.filter((attribute) => !attribute.passed) ?? [];
  const passedAttributes = analysis?.attributes.filter((attribute) => attribute.passed).length ?? 0;
  const isProjectScope = activeScope.scopeType === 'PROJECT';
  const activeModule = activeScope.scopeType === 'MODULE' ? workspace.modulesById[activeScope.moduleId] : null;
  const scopeStats = useMemo(() => {
    if (activeScope.scopeType === 'BUSINESS_REQUIREMENTS') {
      return {
        title: 'Requerimientos de negocio',
        description: 'Evalua solo el subconjunto de requerimientos de negocio.',
        businessRequirementCount: workspace.businessRequirementOrder.length,
        requirementCount: 0,
        moduleCount: 0,
      };
    }

    if (activeScope.scopeType === 'MODULE') {
      const moduleIds = activeModule ? [activeModule.id, ...activeModule.childIds] : [activeScope.moduleId];
      const requirementCount = Object.values(workspace.requirementsById).filter((requirement) =>
        moduleIds.includes(requirement.moduleId),
      ).length;

      return {
        title: activeModule ? `Modulo: ${activeModule.name}` : 'Modulo',
        description: 'Evalua los requerimientos del modulo o submodulos incluidos.',
        businessRequirementCount: 0,
        requirementCount,
        moduleCount: moduleIds.length,
      };
    }

    return {
      title: 'Proyecto completo',
      description: 'Evalua requerimientos de negocio y requerimientos normales de todo el proyecto.',
      businessRequirementCount: workspace.businessRequirementOrder.length,
      requirementCount: Object.keys(workspace.requirementsById).length,
      moduleCount: Object.keys(workspace.modulesById).length,
    };
  }, [
    activeModule,
    activeScope,
    workspace.businessRequirementOrder.length,
    workspace.businessRequirementsById,
    workspace.modulesById,
    workspace.requirementsById,
  ]);
  const canEvaluate = scopeStats.businessRequirementCount + scopeStats.requirementCount > 0;
  const isEvaluating = reevaluateSetMutation.isPending || isPreparingEvaluation;

  async function handleEvaluate() {
    setIsPreparingEvaluation(true);

    try {
      await flushAll();
      await reevaluateSetMutation.mutateAsync(activeScope);
    } catch {
      // The mutation and sync layers already surface user-facing errors.
    } finally {
      setIsPreparingEvaluation(false);
    }
  }

  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) {
          setActiveScope(scope);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size={size === 'xs' ? 'xs' : size === 'icon' ? 'icon' : undefined}>
          <EyeIcon data-icon="inline-start" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="border-b px-6 pt-6 pb-4">
          <div className="flex items-start justify-between gap-5 pr-8">
            <div className="min-w-0">
              <DialogTitle>Calidad del conjunto</DialogTitle>
              <DialogDescription className="mt-2">{scopeStats.description}</DialogDescription>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Badge variant="outline">{scopeStats.title}</Badge>
                {!isProjectScope ? (
                  <Button variant="ghost" size="xs" onClick={() => setActiveScope({ scopeType: 'PROJECT' })}>
                    Ver proyecto completo
                    {projectAnalysis ? (
                      <span className="ml-1 text-muted-foreground">
                        {formatQualityScore(projectAnalysis.overallScore)}
                      </span>
                    ) : null}
                  </Button>
                ) : scope.scopeType !== 'PROJECT' ? (
                  <Button variant="ghost" size="xs" onClick={() => setActiveScope(scope)}>
                    Volver al subconjunto
                  </Button>
                ) : null}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-3xl font-semibold tabular-nums">{formatQualityScore(score)}</div>
              <div className="mt-1 text-xs text-muted-foreground">calificacion</div>
            </div>
          </div>
        </DialogHeader>

        <div className="max-h-[calc(100vh-14rem)] overflow-y-auto px-6 py-5">
          <section className="grid gap-4 rounded-md border border-border/70 bg-muted/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BarChart3Icon className="size-4 text-muted-foreground" />
                <h3 className="text-sm font-medium">Estado general</h3>
              </div>
              <Badge
                variant={analysis?.status === 'FAILED' ? 'destructive' : analysis?.isPassing ? 'secondary' : 'outline'}
              >
                {statusLabel}
              </Badge>
            </div>
            <Progress value={progressValue} className="h-1.5 bg-muted" />
            <p className="text-sm leading-6 text-muted-foreground">
              {analysis?.summary ??
                'Todavia no hay una evaluacion para este subconjunto. Ejecuta el analisis para identificar brechas, contradicciones y oportunidades de mejora.'}
            </p>
          </section>

          <section className="mt-5 grid gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-border/70 px-4 py-3">
              <div className="text-2xl font-semibold tabular-nums">{scopeStats.businessRequirementCount}</div>
              <div className="mt-1 text-xs text-muted-foreground">Req. de negocio</div>
            </div>
            {activeScope.scopeType !== 'BUSINESS_REQUIREMENTS' ? (
              <>
                <div className="rounded-md border border-border/70 px-4 py-3">
                  <div className="text-2xl font-semibold tabular-nums">{scopeStats.requirementCount}</div>
                  <div className="mt-1 text-xs text-muted-foreground">Req. normales</div>
                </div>
                <div className="rounded-md border border-border/70 px-4 py-3">
                  <div className="text-2xl font-semibold tabular-nums">{scopeStats.moduleCount}</div>
                  <div className="mt-1 text-xs text-muted-foreground">Modulos/submodulos</div>
                </div>
              </>
            ) : null}
            <div className="rounded-md border border-border/70 px-4 py-3">
              <div className="text-2xl font-semibold tabular-nums">
                {passedAttributes}/{analysis?.attributes.length ?? 0}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">Atributos aprobados</div>
            </div>
          </section>

          {!canEvaluate ? (
            <div className="mt-5 rounded-md border border-dashed border-border/70 px-4 py-5 text-sm text-muted-foreground">
              Este subconjunto no tiene requerimientos para evaluar.
            </div>
          ) : null}

          {analysis?.status === 'FAILED' ? (
            <div className="mt-5 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              No se pudo completar la evaluacion mas reciente. Puedes reintentar despues de guardar cambios pendientes.
            </div>
          ) : null}

          {failedAttributes.length > 0 ? (
            <section className="mt-5 grid gap-3">
              <h3 className="text-sm font-medium">Hallazgos que requieren atencion</h3>
              <div className="grid gap-2">
                {failedAttributes.map((attribute) => (
                  <article
                    key={`finding-${attribute.attribute}`}
                    className="rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-3"
                  >
                    <div className="flex items-start gap-3">
                      <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" />
                      <div className="min-w-0">
                        <h4 className="text-sm font-medium">
                          {getRequirementSetQualityAttributeLabel(attribute.attribute)}
                        </h4>
                        <p className="mt-1 text-sm leading-6 text-muted-foreground">{attribute.message}</p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          <section className="mt-5 grid gap-3">
            <h3 className="text-sm font-medium">Atributos evaluados</h3>
            {analysis?.attributes.length ? (
              <div className="grid gap-2">
                {analysis.attributes.map((attribute) => (
                  <article key={attribute.attribute} className="rounded-md border border-border/70 px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {attribute.passed ? (
                            <CheckCircle2Icon className="size-4 text-emerald-600 dark:text-emerald-300" />
                          ) : (
                            <XCircleIcon className="size-4 text-destructive" />
                          )}
                          <h4 className="text-sm font-medium">
                            {getRequirementSetQualityAttributeLabel(attribute.attribute)}
                          </h4>
                        </div>
                        <p className="mt-2 text-sm leading-6 text-muted-foreground">{attribute.message}</p>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 text-sm font-semibold tabular-nums',
                          getScoreToneClassName(attribute.score),
                        )}
                      >
                        {attribute.score}/5
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-border/70 px-4 py-5 text-sm text-muted-foreground">
                No hay atributos evaluados todavia.
              </div>
            )}
          </section>

          <div className="mt-5 text-xs text-muted-foreground">
            Ultima evaluacion: {formatUpdatedAt(analysis?.updatedAt)}
          </div>
        </div>

        <DialogFooter className="border-t px-6 py-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleEvaluate()}
            disabled={isEvaluating || !canEvaluate}
          >
            {isEvaluating ? (
              <LoaderCircleIcon data-icon="inline-start" className="animate-spin" />
            ) : (
              <RefreshCcwIcon data-icon="inline-start" />
            )}
            {isEvaluating ? 'Evaluando...' : analysis ? 'Reevaluar conjunto' : 'Evaluar conjunto'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

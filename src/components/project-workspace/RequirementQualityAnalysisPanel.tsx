'use client';

import type { ReactNode } from 'react';
import { CheckCheckIcon, EyeIcon, LoaderCircleIcon, RefreshCcwIcon } from 'lucide-react';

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
import { Tooltip, TooltipContent, TooltipTrigger } from '#/components/ui/tooltip';
import { cn } from '#/lib/utils';
import {
  useReevaluateBusinessRequirementQualityMutation,
  useReevaluateRequirementQualityMutation,
} from '#/hooks/project-workspace/use-workspace-persistence';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import type {
  BusinessRequirementQualityAttributeName,
  ProjectBusinessRequirementRecord,
  ProjectRequirementRecord,
  RequirementQualityAttributeName,
} from './types';
import { RequirementQualityCorrectionDialog } from './RequirementQualityCorrectionDialog';

export function getRequirementQualityAttributeLabel(attribute: RequirementQualityAttributeName) {
  switch (attribute) {
    case 'NECESSARY':
      return 'Necesario';
    case 'APPROPRIATE':
      return 'Apropiado';
    case 'UNAMBIGUOUS':
      return 'No ambiguo';
    case 'COMPLETE':
      return 'Completo';
    case 'SINGULAR':
      return 'Singular';
    case 'FEASIBLE':
      return 'Factible';
    case 'VERIFIABLE':
      return 'Verificable';
    case 'CORRECT':
      return 'Correcto';
    case 'CONFORMING':
      return 'Conforme';
    default:
      return attribute;
  }
}

export function getBusinessRequirementQualityAttributeLabel(attribute: BusinessRequirementQualityAttributeName) {
  switch (attribute) {
    case 'NECESSARY':
      return 'Necesario';
    case 'APPROPRIATE':
      return 'Apropiado';
    case 'UNAMBIGUOUS':
      return 'No ambiguo';
    case 'COMPLETE':
      return 'Completo';
    case 'SINGULAR':
      return 'Singular';
    case 'FEASIBLE':
      return 'Factible';
    case 'VALIDATABLE':
      return 'Validable';
    case 'CORRECT':
      return 'Correcto';
    case 'CONFORMING':
      return 'Conforme';
    default:
      return attribute;
  }
}

export function getRequirementQualityStatusLabel(requirement: ProjectRequirementRecord) {
  if (requirement.qualityStatus.state === 'pending') {
    return 'Sin evaluación';
  }
  if (requirement.qualityStatus.state === 'failed') {
    return 'Error';
  }
  if (requirement.qualityStatus.state === 'not-evaluable') {
    return 'No evaluable';
  }
  if (requirement.qualityStatus.state === 'outdated') {
    return 'Desactualizado';
  }
  return requirement.qualityStatus.verified ? 'Evaluado' : 'Con problemas';
}

export function getBusinessRequirementQualityStatusLabel(requirement: ProjectBusinessRequirementRecord) {
  const analysis = requirement.qualityAnalysis;

  if (analysis.status === 'FAILED') {
    return 'Error';
  }

  if (analysis.status === 'NOT_EVALUABLE') {
    return 'No evaluable';
  }

  if (analysis.isPassing === true) {
    return 'Evaluado';
  }

  if (analysis.isPassing === false) {
    return 'Con problemas';
  }

  return 'Sin evaluación';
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

function getRequirementQualityComputedScore(requirement: ProjectRequirementRecord) {
  const scores = requirement.qualityAnalysis?.attributes.map((attribute) => attribute.score) ?? [];

  if (scores.length > 0) {
    const average = scores.reduce((total, score) => total + score, 0) / scores.length;
    return Math.round(average * 10) / 10;
  }

  return requirement.qualityStatus.score;
}

function getBusinessRequirementQualityComputedScore(requirement: ProjectBusinessRequirementRecord) {
  const scores = requirement.qualityAnalysis.attributes.map((attribute) => attribute.score);

  if (scores.length > 0) {
    const average = scores.reduce((total, score) => total + score, 0) / scores.length;
    return Math.round(average * 10) / 10;
  }

  return requirement.qualityAnalysis.overallScore;
}

function formatQualityScore(score: number | null) {
  if (score === null) {
    return 'Sin calificación';
  }

  return Number.isInteger(score) ? `${score}/5` : `${score.toFixed(1)}/5`;
}

export function RequirementQualityBadge({
  requirementType,
  requirement,
}: {
  requirementType: 'requirement' | 'businessRequirement';
  requirement: ProjectRequirementRecord | ProjectBusinessRequirementRecord;
}) {
  let variant: 'link' | 'outline' = 'outline';
  if (requirementType === 'requirement') {
    variant = (requirement as ProjectRequirementRecord).qualityStatus.verified ? 'link' : 'outline';
  } else {
    variant = (requirement as ProjectBusinessRequirementRecord).qualityAnalysis.isPassing ? 'link' : 'outline';
  }

  let score: number | null = null;
  if (requirementType === 'requirement') {
    score = (requirement as ProjectRequirementRecord).qualityStatus.score;
  } else {
    score = (requirement as ProjectBusinessRequirementRecord).qualityAnalysis.overallScore;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant={variant} className={cn('hover:bg-foreground/5')}>
          <CheckCheckIcon className="size-4" />
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs">
        Calidad: {formatQualityScore(score)}
      </TooltipContent>
    </Tooltip>
  );
}

export function BusinessRequirementQualityAnalysisPanel({
  businessRequirementId,
  className,
}: {
  businessRequirementId: string;
  className?: string;
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const businessRequirement = workspace.businessRequirementsById[businessRequirementId];
  const score = getBusinessRequirementQualityComputedScore(businessRequirement);
  const progressValue = score ? (score / 5) * 100 : 0;

  return (
    <section className={cn('grid gap-2', className)}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-foreground">Calidad</span>
        <span className="text-sm font-semibold tabular-nums text-foreground">{formatQualityScore(score)}</span>
      </div>
      <Progress value={progressValue} className="h-1.5 bg-muted" />
      <div className="flex justify-end">
        <BusinessRequirementQualityDetailDialog businessRequirementId={businessRequirement.id}>
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">
            <EyeIcon data-icon="inline-start" />
            Vista detallada
          </Button>
        </BusinessRequirementQualityDetailDialog>
      </div>
    </section>
  );
}

export function BusinessRequirementQualityDetailDialog({
  businessRequirementId,
  children,
}: {
  businessRequirementId: string;
  children?: ReactNode;
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const businessRequirement = workspace.businessRequirementsById[businessRequirementId];
  const reevaluateMutation = useReevaluateBusinessRequirementQualityMutation(workspace.project.id);
  const analysis = businessRequirement.qualityAnalysis;
  const score = getBusinessRequirementQualityComputedScore(businessRequirement);
  const progressValue = score ? (score / 5) * 100 : 0;
  const statusLabel = getBusinessRequirementQualityStatusLabel(businessRequirement);

  return (
    <Dialog>
      <DialogTrigger asChild>
        {children ?? (
          <Button variant="outline" size="sm">
            <EyeIcon data-icon="inline-start" />
            Vista detallada
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="border-b px-6 pt-6 pb-4">
          <div className="flex items-start justify-between gap-4 pr-8">
            <div className="min-w-0">
              <DialogTitle>Análisis de calidad</DialogTitle>
              <DialogDescription className="mt-2">
                {businessRequirement.code} · {statusLabel}
              </DialogDescription>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-2xl font-semibold tabular-nums">{formatQualityScore(score)}</div>
              <div className="mt-1 text-xs text-muted-foreground">calificación general</div>
            </div>
          </div>
        </DialogHeader>

        <div className="grid max-h-[calc(100vh-14rem)] gap-5 overflow-y-auto px-6 py-5">
          <section className="grid gap-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium">Comentario general</h3>
              <Badge variant="outline">{statusLabel}</Badge>
            </div>
            <Progress value={progressValue} className="h-1.5 bg-muted" />
            <p className="text-sm leading-6 text-muted-foreground">
              {analysis.summary ?? 'Todavía no se ha ejecutado el análisis de calidad.'}
            </p>
          </section>

          {analysis.status === 'FAILED' ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              No se pudo completar la evaluación más reciente.
            </div>
          ) : null}

          {analysis.status === 'NOT_EVALUABLE' ? (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-200">
              Este texto no expresa un requerimiento de negocio evaluable.
            </div>
          ) : null}

          {analysis.attributes.length ? (
            <section className="grid gap-3">
              <h3 className="text-sm font-medium">Atributos evaluados</h3>
              <div className="grid gap-2">
                {analysis.attributes.map((attribute) => (
                  <article key={attribute.attribute} className="rounded-md border border-border/70 px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="text-sm font-medium">
                          {getBusinessRequirementQualityAttributeLabel(attribute.attribute)}
                        </h4>
                        <p className="mt-1 text-sm leading-6 text-muted-foreground">{attribute.message}</p>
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
            </section>
          ) : (
            <div className="rounded-md border border-dashed border-border/70 px-4 py-4 text-sm text-muted-foreground">
              Aún no hay atributos evaluados para este requerimiento.
            </div>
          )}
        </div>

        <DialogFooter className="border-t px-6 py-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => reevaluateMutation.mutate(businessRequirement.id)}
            disabled={reevaluateMutation.isPending}
          >
            {reevaluateMutation.isPending ? (
              <LoaderCircleIcon data-icon="inline-start" className="animate-spin" />
            ) : (
              <RefreshCcwIcon data-icon="inline-start" />
            )}
            {reevaluateMutation.isPending ? 'Evaluando...' : 'Reevaluar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RequirementQualityAnalysisPanel({
  requirementId,
  className,
}: {
  requirementId: string;
  className?: string;
  detailed?: boolean;
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const requirement = workspace.requirementsById[requirementId];
  const score = getRequirementQualityComputedScore(requirement);
  const progressValue = score ? (score / 5) * 100 : 0;

  return (
    <section className={cn('grid gap-2', className)}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-foreground">Calidad</span>
        <span className="text-sm font-semibold tabular-nums text-foreground">{formatQualityScore(score)}</span>
      </div>
      <Progress value={progressValue} className="h-1.5 bg-muted" />
      <div className="flex justify-end">
        <RequirementQualityDetailDialog requirementId={requirement.id}>
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">
            <EyeIcon data-icon="inline-start" />
            Vista detallada
          </Button>
        </RequirementQualityDetailDialog>
      </div>
    </section>
  );
}

export function RequirementQualityDetailDialog({
  requirementId,
  children,
}: {
  requirementId: string;
  children?: ReactNode;
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const requirement = workspace.requirementsById[requirementId];
  const reevaluateMutation = useReevaluateRequirementQualityMutation(workspace.project.id);
  const analysis = requirement.qualityAnalysis;
  const score = getRequirementQualityComputedScore(requirement);
  const progressValue = score ? (score / 5) * 100 : 0;

  return (
    <Dialog>
      <DialogTrigger asChild>
        {children ?? (
          <Button variant="outline" size="sm">
            <EyeIcon data-icon="inline-start" />
            Vista detallada
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="border-b px-6 pt-6 pb-4">
          <div className="flex items-start justify-between gap-4 pr-8">
            <div className="min-w-0">
              <DialogTitle>Análisis de calidad</DialogTitle>
              <DialogDescription className="mt-2">
                {requirement.code} · {getRequirementQualityStatusLabel(requirement)}
              </DialogDescription>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-2xl font-semibold tabular-nums">{formatQualityScore(score)}</div>
              <div className="mt-1 text-xs text-muted-foreground">calificación general</div>
            </div>
          </div>
        </DialogHeader>

        <div className="grid max-h-[calc(100vh-14rem)] gap-5 overflow-y-auto px-6 py-5">
          <section className="grid gap-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium">Comentario general</h3>
              <Badge variant="outline">{getRequirementQualityStatusLabel(requirement)}</Badge>
            </div>
            <Progress value={progressValue} className="h-1.5 bg-muted" />
            <p className="text-sm leading-6 text-muted-foreground">{requirement.qualityStatus.summary}</p>
          </section>

          {!analysis ? (
            <div className="rounded-md border border-dashed border-border/70 px-4 py-4 text-sm text-muted-foreground">
              El análisis se ejecutará al crear nuevos requerimientos. Para los existentes, usa reevaluar.
            </div>
          ) : null}

          {analysis?.status === 'FAILED' ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              No se pudo completar la evaluación más reciente.
            </div>
          ) : null}

          {analysis?.status === 'NOT_EVALUABLE' ? (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-200">
              Este texto no expresa un requerimiento evaluable.
            </div>
          ) : null}

          {analysis?.attributes.length ? (
            <section className="grid gap-3">
              <h3 className="text-sm font-medium">Atributos evaluados</h3>
              <div className="grid gap-2">
                {analysis.attributes.map((attribute) => (
                  <article key={attribute.attribute} className="rounded-md border border-border/70 px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="text-sm font-medium">
                          {getRequirementQualityAttributeLabel(attribute.attribute)}
                        </h4>
                        <p className="mt-1 text-sm leading-6 text-muted-foreground">{attribute.message}</p>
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
                    {attribute.score < 5 ? (
                      <div className="mt-3 grid gap-2 border-t border-border/60 pt-3 text-sm leading-6 text-muted-foreground">
                        {attribute.reason ? (
                          <p>
                            <span className="font-medium text-foreground">Motivo: </span>
                            {attribute.reason}
                          </p>
                        ) : null}
                        {attribute.recommendation ? (
                          <p>
                            <span className="font-medium text-foreground">Recomendación: </span>
                            {attribute.recommendation}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <DialogFooter className="border-t px-6 py-4 sm:justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={() => reevaluateMutation.mutate(requirement.id)}
            disabled={reevaluateMutation.isPending}
          >
            {reevaluateMutation.isPending ? (
              <LoaderCircleIcon data-icon="inline-start" className="animate-spin" />
            ) : (
              <RefreshCcwIcon data-icon="inline-start" />
            )}
            {reevaluateMutation.isPending ? 'Evaluando...' : 'Reevaluar'}
          </Button>
          <RequirementQualityCorrectionDialog requirementId={requirement.id} buttonSize="sm" />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

'use client';

import type { ComponentProps } from 'react';

import { Badge } from '#/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card';
import { Separator } from '#/components/ui/separator';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import { cn } from '#/lib/utils';
import { BusinessRequirementActionsContextMenu, ProjectRequirementActionsContextMenu } from './RequirementActions';
import { RequirementQualityBadge } from './RequirementQualityAnalysisPanel';

type RequirementCardProps =
  | ({
      kind?: 'requirement';
      requirementId: string;
    } & ComponentProps<'div'>)
  | ({
      kind: 'businessRequirement';
      requirementId: string;
    } & ComponentProps<'div'>);

function getBusinessRequirementStateLabel(state: string) {
  switch (state) {
    case 'PROPOSED':
      return 'Propuesto';
    case 'IN_REVIEW':
      return 'En revision';
    case 'APPROVED':
      return 'Validado';
    case 'REJECTED':
      return 'Rechazado';
    default:
      return state;
  }
}

export function RequirementCard(props: RequirementCardProps) {
  if (props.kind === 'businessRequirement') {
    const { kind: _kind, requirementId, ...cardProps } = props;
    return <BusinessRequirementCard requirementId={requirementId} cardProps={cardProps} />;
  }

  const { kind: _kind, requirementId, ...cardProps } = props;
  return <ProjectRequirementCard requirementId={requirementId} cardProps={cardProps} />;
}

function ProjectRequirementCard({
  requirementId,
  cardProps,
}: {
  requirementId: string;
  cardProps: ComponentProps<'div'>;
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const selectedRequirementId = useProjectWorkspaceStore((state) => state.selectedRequirementId);
  const selectRequirement = useProjectWorkspaceStore((state) => state.selectRequirement);
  const openRequirementDetail = useProjectWorkspaceStore((state) => state.openRequirementDetail);

  const requirement = workspace.requirementsById[requirementId];
  const isSelected = selectedRequirementId === requirementId;
  const { className, onClick, onDoubleClick, onContextMenu, ...restCardProps } = cardProps;

  return (
    <ProjectRequirementActionsContextMenu requirementId={requirementId}>
      <Card
        {...restCardProps}
        className={cn(
          'cursor-pointer gap-2 bg-transparent transition-all hover:bg-card/50',
          isSelected && 'bg-card hover:bg-card',
          className,
        )}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) {
            selectRequirement(requirementId);
          }
        }}
        onDoubleClick={(event) => {
          onDoubleClick?.(event);
          if (!event.defaultPrevented) {
            openRequirementDetail(requirement.id);
          }
        }}
        onContextMenu={(event) => {
          onContextMenu?.(event);
          if (!event.defaultPrevented) {
            selectRequirement(requirementId);
          }
        }}
      >
        <CardHeader>
          <div className="flex flex-col gap-2">
            <div className="flex min-w-0 flex-1 items-center justify-between gap-4">
              <CardTitle className="text-lg tracking-tight">{requirement.code}</CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{requirement.status}</Badge>
                <RequirementQualityBadge requirementType="requirement" requirement={requirement} />
              </div>
            </div>
            <CardDescription className="mt-2 text-base leading-8 text-foreground">{requirement.text}</CardDescription>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <Separator className="mb-2" />
          <div className="flex flex-wrap justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="outline">Criterios: {requirement.acceptanceCriteria.length}</Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    </ProjectRequirementActionsContextMenu>
  );
}

function BusinessRequirementCard({
  requirementId,
  cardProps,
}: {
  requirementId: string;
  cardProps: ComponentProps<'div'>;
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const selectedBusinessRequirementId = useProjectWorkspaceStore((state) => state.selectedBusinessRequirementId);
  const selectBusinessRequirement = useProjectWorkspaceStore((state) => state.selectBusinessRequirement);

  const requirement = workspace.businessRequirementsById[requirementId];
  const isSelected = selectedBusinessRequirementId === requirementId;
  const { className, onClick, onContextMenu, ...restCardProps } = cardProps;

  return (
    <BusinessRequirementActionsContextMenu requirementId={requirementId}>
      <Card
        {...restCardProps}
        className={cn(
          'cursor-pointer gap-2 bg-transparent transition-all hover:bg-card/50',
          isSelected && 'bg-card hover:bg-card',
          className,
        )}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) {
            selectBusinessRequirement(requirementId);
          }
        }}
        onContextMenu={(event) => {
          onContextMenu?.(event);
          if (!event.defaultPrevented) {
            selectBusinessRequirement(requirementId);
          }
        }}
      >
        <CardHeader>
          <div className="flex flex-col gap-2">
            <div className="flex min-w-0 flex-1 items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-2">
                <CardTitle className="text-lg tracking-tight">{requirement.code}</CardTitle>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{getBusinessRequirementStateLabel(requirement.state)}</Badge>
                <RequirementQualityBadge requirementType="businessRequirement" requirement={requirement} />
              </div>
            </div>
            <CardDescription className="mt-2 text-base leading-8 text-foreground">
              {requirement.description}
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <Separator className="mb-2" />
          <div className="flex flex-wrap justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">Derivados: {requirement.derivedRequirementIds.length}</Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    </BusinessRequirementActionsContextMenu>
  );
}

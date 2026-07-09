'use client';

import { InfoIcon } from 'lucide-react';

import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '#/components/ui/empty';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';

import { BusinessRequirementEditorPanel } from './business-requirement-editor-panel';
import { GlossaryEditorPanel } from './glossary-editor-panel';
import { RequirementEditorPanel } from './requirement-editor-panel';
import { RoleEditorPanel } from './role-editor-panel';

export function EditorPanel() {
  const activeSection = useProjectWorkspaceStore((state) => state.activeSection);
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const selectedRequirementId = useProjectWorkspaceStore((state) => state.selectedRequirementId);
  const selectedGlossaryTermId = useProjectWorkspaceStore((state) => state.selectedGlossaryTermId);
  const selectedRoleId = useProjectWorkspaceStore((state) => state.selectedRoleId);
  const selectedBusinessRequirementId = useProjectWorkspaceStore((state) => state.selectedBusinessRequirementId);

  if (activeSection === 'overview') {
    return (
      <Empty className="h-full border-none bg-transparent">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <InfoIcon />
          </EmptyMedia>
          <EmptyTitle>Información general</EmptyTitle>
          <EmptyDescription>Edita la descripción, listas y alcance en el panel central.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  if (activeSection === 'module') {
    const requirement = selectedRequirementId ? workspace.requirementsById[selectedRequirementId] : null;
    return <RequirementEditorPanel requirementId={requirement?.id ?? null} />;
  }

  if (activeSection === 'glossary') {
    const term = selectedGlossaryTermId ? workspace.glossaryTermsById[selectedGlossaryTermId] : null;
    return <GlossaryEditorPanel glossaryTermId={term?.id ?? null} />;
  }

  if (activeSection === 'roles') {
    const role = selectedRoleId ? workspace.rolesById[selectedRoleId] : null;
    return <RoleEditorPanel roleId={role?.id ?? null} />;
  }

  const businessRequirement = selectedBusinessRequirementId
    ? workspace.businessRequirementsById[selectedBusinessRequirementId]
    : null;

  return <BusinessRequirementEditorPanel businessRequirementId={businessRequirement?.id ?? null} />;
}

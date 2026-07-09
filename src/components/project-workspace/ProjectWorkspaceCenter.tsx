import RequirementDetailView from './center-views/RequirementDetailView';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import ModuleWorkspaceView from './center-views/ModuleWorkspaceView';
import GlossaryView from './center-views/GlossaryView';
import RolesView from './center-views/RolesView';
import BusinessRequirementsView from './center-views/BusinessRequirementsView';
import ProjectOverviewView from './center-views/ProjectOverviewView';
import type { WorkspaceSearchIndex } from './types';

export type ProjectWorkspaceCenterProps = {
  searchIndex: WorkspaceSearchIndex;
};

export function ProjectWorkspaceCenter({ searchIndex }: ProjectWorkspaceCenterProps) {
  const activeSection = useProjectWorkspaceStore((state) => state.activeSection);
  const selectedModuleId = useProjectWorkspaceStore((state) => state.selectedModuleId);
  const focusedSubmoduleId = useProjectWorkspaceStore((state) => state.focusedSubmoduleId);
  const openedRequirementId = useProjectWorkspaceStore((state) => state.openedRequirementId);

  if (activeSection === 'module' && openedRequirementId) {
    return <RequirementDetailView requirementId={openedRequirementId} />;
  }

  if (activeSection === 'overview') {
    return <ProjectOverviewView />;
  }

  if (activeSection === 'module') {
    return <ModuleWorkspaceView moduleId={selectedModuleId} focusedSubmoduleId={focusedSubmoduleId} />;
  }

  if (activeSection === 'glossary') {
    return <GlossaryView searchIndex={searchIndex} />;
  }

  if (activeSection === 'roles') {
    return <RolesView searchIndex={searchIndex} />;
  }

  return <BusinessRequirementsView searchIndex={searchIndex} />;
}

import { useMemo, useState } from 'react';
import { BriefcaseBusinessIcon, FolderTreeIcon, InfoIcon, LibraryBigIcon } from 'lucide-react';
import { toast } from 'sonner';

import { SidebarContent, SidebarSeparator } from '#/components/ui/sidebar';

import {
  useProjectWorkspaceStore,
  useProjectWorkspaceStoreApi,
} from '#/hooks/project-workspace/use-project-workspace-store';
import { useWorkspaceSync, workspaceSyncKeys } from '#/hooks/project-workspace/use-workspace-sync';
import {
  useCreateProjectModuleMutation,
  useDeleteProjectModuleMutation,
  useUpdateProjectModuleMutation,
} from '#/hooks/project-workspace/use-workspace-persistence';
import { downloadProjectWorkspaceCsv, downloadProjectWorkspacePdf } from '#/lib/project-workspace/export';
import type { ProjectExportFormat, ProjectExportOptions } from '#/lib/project-workspace/export';
import { createWorkspaceSearchIndex } from '../utils';
import { ExportOptionsDialog } from './export-options-dialog';
import { ProjectSidebarHeader } from './sidebar-header';
import { SidebarSectionsNav } from './sidebar-sections-nav';
import type { SidebarSectionItem } from './sidebar-sections-nav';
import { SidebarModulesTree } from './sidebar-modules-tree';
import { SidebarModuleDialogs } from './sidebar-module-dialogs';
import { WorkspaceCommandSearch } from '../WorkspaceCommandSearch';

export default function ProjectWorkspaceSidebar({
  searchIndex: _searchIndex,
}: {
  searchIndex: ReturnType<typeof createWorkspaceSearchIndex>;
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const workspaceStore = useProjectWorkspaceStoreApi();
  const { enqueueChange, flushAll } = useWorkspaceSync();
  const activeSection = useProjectWorkspaceStore((state) => state.activeSection);
  const focusedSubmoduleId = useProjectWorkspaceStore((state) => state.focusedSubmoduleId);
  const expandedModuleIds = useProjectWorkspaceStore((state) => state.expandedModuleIds);
  const setActiveSection = useProjectWorkspaceStore((state) => state.setActiveSection);
  const selectModule = useProjectWorkspaceStore((state) => state.selectModule);
  const focusSubmodule = useProjectWorkspaceStore((state) => state.focusSubmodule);
  const setExpandedModule = useProjectWorkspaceStore((state) => state.setExpandedModule);
  const updateProjectName = useProjectWorkspaceStore((state) => state.updateProjectName);
  const createProjectModuleMutation = useCreateProjectModuleMutation(workspace.project.id);
  const updateProjectModuleMutation = useUpdateProjectModuleMutation(workspace.project.id);
  const deleteProjectModuleMutation = useDeleteProjectModuleMutation(workspace.project.id);
  const [renameTargetId, setRenameTargetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [createParentId, setCreateParentId] = useState<string | null | undefined>(undefined);
  const [createNameDraft, setCreateNameDraft] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ProjectExportFormat | null>(null);
  const commandSearchIndex = useMemo(
    () => createWorkspaceSearchIndex(workspace, commandQuery),
    [commandQuery, workspace],
  );

  const renameTarget = renameTargetId ? workspace.modulesById[renameTargetId] : null;
  const deleteTarget = deleteTargetId ? workspace.modulesById[deleteTargetId] : null;
  const createParent = createParentId ? workspace.modulesById[createParentId] : null;

  function openRenameDialog(moduleId: string) {
    const module = workspace.modulesById[moduleId];

    setRenameTargetId(module.id);
    setRenameDraft(module.name);
  }

  function openDeleteDialog(moduleId: string) {
    const module = workspace.modulesById[moduleId];

    setDeleteTargetId(module.id);
  }

  function openCreateModuleDialog(parentId: string | null) {
    setCreateParentId(parentId);
    setCreateNameDraft('');
  }

  const sectionItems: SidebarSectionItem[] = [
    {
      key: 'overview',
      label: 'Información general',
      icon: InfoIcon,
    },
    {
      key: 'glossary',
      label: 'Glosario',
      icon: LibraryBigIcon,
    },
    {
      key: 'roles',
      label: 'Roles',
      icon: BriefcaseBusinessIcon,
    },
    {
      key: 'businessRequirements',
      label: 'Requerimientos de negocio',
      icon: FolderTreeIcon,
    },
  ];

  const visibleRootModules = workspace.rootModuleIds.map((id) => workspace.modulesById[id]);

  function closeCreateDialog() {
    setCreateParentId(undefined);
    setCreateNameDraft('');
  }

  function closeRenameDialog() {
    setRenameTargetId(null);
    setRenameDraft('');
  }

  function closeDeleteDialog() {
    setDeleteTargetId(null);
  }

  function handleCreateModule() {
    createProjectModuleMutation.mutate(
      {
        name: createNameDraft.trim(),
        parentId: createParentId ?? null,
      },
      {
        onSuccess: closeCreateDialog,
      },
    );
  }

  function handleRenameModule() {
    if (!renameTarget) {
      return;
    }

    updateProjectModuleMutation.mutate(
      {
        moduleId: renameTarget.id,
        name: renameDraft.trim(),
        description: renameTarget.description,
      },
      {
        onSuccess: closeRenameDialog,
      },
    );
  }

  function handleDeleteModule() {
    if (!deleteTarget) {
      return;
    }

    deleteProjectModuleMutation.mutate(deleteTarget.id, {
      onSuccess: closeDeleteDialog,
    });
  }

  function handleProjectNameCommit(name: string) {
    const nextName = name.trim();

    if (!nextName || nextName === workspace.project.name) {
      return;
    }

    updateProjectName(nextName);
    enqueueChange({
      entityKey: workspaceSyncKeys.project(),
      scope: 'project',
      operation: {
        type: 'project.update',
        name: nextName,
      },
    });
  }

  function handleSearchOpenChange(open: boolean) {
    setSearchOpen(open);
    if (!open) {
      setCommandQuery('');
    }
  }

  async function handleExportFromDialog(format: ProjectExportFormat, options: ProjectExportOptions) {
    setExportingFormat(format);

    try {
      await flushAll();
      const latestWorkspace = workspaceStore.getState().workspace;

      if (format === 'pdf') {
        downloadProjectWorkspacePdf(latestWorkspace, new Date(), options);
        toast.success('Exportacion a PDF generada');
        return;
      }

      downloadProjectWorkspaceCsv(latestWorkspace, new Date(), options);
      toast.success('Exportacion a CSV generada');
    } catch {
      toast.error('No se pudo exportar el proyecto');
    } finally {
      setExportingFormat(null);
      setExportDialogOpen(false);
    }
  }

  return (
    <>
      <ProjectSidebarHeader
        projectName={workspace.project.name}
        searchQuery={commandQuery}
        exportingFormat={exportingFormat}
        onProjectNameCommit={handleProjectNameCommit}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenExportDialog={() => setExportDialogOpen(true)}
      />
      <ExportOptionsDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        onExport={(format, options) => void handleExportFromDialog(format, options)}
        exportingFormat={exportingFormat}
      />
      <WorkspaceCommandSearch
        open={searchOpen}
        onOpenChange={handleSearchOpenChange}
        searchQuery={commandQuery}
        onSearchQueryChange={setCommandQuery}
        searchIndex={commandSearchIndex}
      />

      <SidebarContent className="pb-4">
        <SidebarSectionsNav items={sectionItems} activeSection={activeSection} onSelectSection={setActiveSection} />

        <SidebarSeparator />

        <SidebarModulesTree
          visibleRootModules={visibleRootModules}
          modulesById={workspace.modulesById}
          expandedModuleIds={expandedModuleIds}
          focusedSubmoduleId={focusedSubmoduleId}
          onCreateRootModule={() => openCreateModuleDialog(null)}
          onCreateSubmodule={openCreateModuleDialog}
          onRenameModule={openRenameDialog}
          onDeleteModule={openDeleteDialog}
          onSelectModule={selectModule}
          onFocusSubmodule={(moduleId, submoduleId) => {
            selectModule(moduleId);
            focusSubmodule(submoduleId);
          }}
          onSetExpandedModule={setExpandedModule}
        />
      </SidebarContent>

      <SidebarModuleDialogs
        createParentId={createParentId}
        createParent={createParent}
        createNameDraft={createNameDraft}
        onCreateNameDraftChange={setCreateNameDraft}
        onCreateOpenChange={(open) => {
          if (!open) {
            closeCreateDialog();
          }
        }}
        onCancelCreate={closeCreateDialog}
        onConfirmCreate={handleCreateModule}
        isCreatePending={createProjectModuleMutation.isPending}
        renameTarget={renameTarget}
        renameDraft={renameDraft}
        onRenameDraftChange={setRenameDraft}
        onRenameOpenChange={(open) => {
          if (!open) {
            closeRenameDialog();
          }
        }}
        onCancelRename={closeRenameDialog}
        onConfirmRename={handleRenameModule}
        isRenamePending={updateProjectModuleMutation.isPending}
        deleteTarget={deleteTarget}
        onDeleteOpenChange={(open) => {
          if (!open) {
            closeDeleteDialog();
          }
        }}
        onCancelDelete={closeDeleteDialog}
        onConfirmDelete={handleDeleteModule}
        isDeletePending={deleteProjectModuleMutation.isPending}
      />
    </>
  );
}

'use client';

import { Fragment, useEffect, useMemo } from 'react';
import type { ComponentType } from 'react';
import {
  BookOpenTextIcon,
  BriefcaseBusinessIcon,
  FileTextIcon,
  FolderTreeIcon,
  LibraryBigIcon,
  ChevronRightIcon,
} from 'lucide-react';

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '#/components/ui/command';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import { normalizeQuery } from './utils';
import type { WorkspaceSearchIndex, WorkspaceSearchResult, WorkspaceSearchResultKind } from './types';

interface WorkspaceCommandSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  searchIndex: WorkspaceSearchIndex;
}

const searchGroups: Array<{
  kind: WorkspaceSearchResultKind;
  heading: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { kind: 'requirement', heading: 'Requerimientos', icon: FileTextIcon },
  { kind: 'module', heading: 'Módulos', icon: FolderTreeIcon },
  { kind: 'businessRequirement', heading: 'Requerimientos de negocio', icon: BookOpenTextIcon },
  { kind: 'role', heading: 'Roles', icon: BriefcaseBusinessIcon },
  { kind: 'glossary', heading: 'Glosario', icon: LibraryBigIcon },
];

export function WorkspaceCommandSearch({
  open,
  onOpenChange,
  searchQuery,
  onSearchQueryChange,
  searchIndex,
}: WorkspaceCommandSearchProps) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const selectModule = useProjectWorkspaceStore((state) => state.selectModule);
  const focusSubmodule = useProjectWorkspaceStore((state) => state.focusSubmodule);
  const openRequirementDetail = useProjectWorkspaceStore((state) => state.openRequirementDetail);
  const selectBusinessRequirement = useProjectWorkspaceStore((state) => state.selectBusinessRequirement);
  const selectRole = useProjectWorkspaceStore((state) => state.selectRole);
  const selectGlossaryTerm = useProjectWorkspaceStore((state) => state.selectGlossaryTerm);
  const hasQuery = normalizeQuery(searchQuery).length > 0;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName.toLowerCase();
      const isTypingTarget =
        target?.isContentEditable || tagName === 'input' || tagName === 'textarea' || tagName === 'select';

      if (isTypingTarget) {
        return;
      }

      if (event.key.toLowerCase() === 'f') {
        event.preventDefault();
        onOpenChange(true);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenChange]);

  const groupedResults = useMemo(
    () =>
      searchGroups
        .map((group) => ({
          ...group,
          results: searchIndex.results.filter((result) => result.kind === group.kind),
        }))
        .filter((group) => group.results.length > 0),
    [searchIndex.results],
  );

  function handleSelectResult(result: WorkspaceSearchResult) {
    switch (result.kind) {
      case 'requirement':
        openRequirementDetail(result.entityId);
        break;
      case 'module': {
        const moduleNode = workspace.modulesById[result.entityId];
        if (moduleNode.parentId) {
          focusSubmodule(moduleNode.id);
        } else {
          selectModule(result.entityId);
        }
        break;
      }
      case 'businessRequirement':
        selectBusinessRequirement(result.entityId);
        break;
      case 'role':
        selectRole(result.entityId);
        break;
      case 'glossary':
        selectGlossaryTerm(result.entityId);
        break;
    }

    onOpenChange(false);
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Buscar..."
      description="Encuentra requerimientos, módulos y otros elementos del workspace."
      className="max-w-2xl bg-card"
      commandProps={{
        shouldFilter: false,
        className: 'bg-background text-foreground',
      }}
    >
      <CommandInput
        value={searchQuery}
        onValueChange={onSearchQueryChange}
        placeholder="Buscar por código, título, contenido o metadatos"
      />
      <CommandList className="max-h-[520px]">
        <CommandEmpty>
          {hasQuery ? 'No se encontraron coincidencias.' : 'Escribe para buscar en el proyecto.'}
        </CommandEmpty>

        {groupedResults.map((group, index) => (
          <Fragment key={group.kind}>
            {index > 0 ? <CommandSeparator /> : null}
            <CommandGroup heading={group.heading}>
              {group.results.map((result) => (
                <WorkspaceCommandResultItem
                  key={result.id}
                  result={result}
                  icon={group.icon}
                  onSelect={() => handleSelectResult(result)}
                />
              ))}
            </CommandGroup>
          </Fragment>
        ))}
      </CommandList>
    </CommandDialog>
  );
}

function WorkspaceCommandResultItem({
  result,
  icon: Icon,
  onSelect,
}: {
  result: WorkspaceSearchResult;
  icon: ComponentType<{ className?: string }>;
  onSelect: () => void;
}) {
  return (
    <CommandItem value={result.keywords} onSelect={onSelect} className="items-center gap-3 px-3 py-3">
      <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border bg-muted/60 text-muted-foreground">
        <Icon className="size-4" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{result.title}</div>
        <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{result.description}</p>
      </div>

      <ChevronRightIcon className="mt-1 size-4 shrink-0 text-muted-foreground opacity-60" />
    </CommandItem>
  );
}

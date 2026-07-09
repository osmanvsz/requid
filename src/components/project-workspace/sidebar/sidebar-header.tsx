import { FileOutputIcon, MoreVerticalIcon, SearchIcon } from 'lucide-react';

import { Button } from '#/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu';
import { Kbd, KbdGroup } from '#/components/ui/kbd';
import { SidebarHeader, SidebarTrigger } from '#/components/ui/sidebar';
import { InlineEditableText } from '../InlineEditableText';
import type { ProjectExportFormat } from '#/lib/project-workspace/export';

interface ProjectSidebarHeaderProps {
  projectName: string;
  searchQuery: string;
  exportingFormat: ProjectExportFormat | null;
  onProjectNameCommit: (name: string) => void;
  onOpenSearch: () => void;
  onOpenExportDialog: () => void;
}

export function ProjectSidebarHeader({
  projectName,
  searchQuery,
  exportingFormat,
  onProjectNameCommit,
  onOpenSearch,
  onOpenExportDialog,
}: ProjectSidebarHeaderProps) {
  const isExporting = exportingFormat !== null;

  return (
    <SidebarHeader className="gap-4 pt-4 pb-1 px-2">
      <div className="flex items-center gap-3">
        <SidebarTrigger />
        <div className="min-w-0 flex-1">
          <InlineEditableText
            value={projectName}
            onCommit={onProjectNameCommit}
            displayClassName="truncate! text-base! font-semibold! text-center!"
            inputClassName="truncate! text-base! font-semibold! text-center!"
          />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-xs">
              <MoreVerticalIcon />
              <span className="sr-only">Exportar</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60">
            <DropdownMenuGroup>
              <DropdownMenuItem disabled={isExporting} onClick={onOpenExportDialog}>
                <FileOutputIcon data-icon="inline-start" />
                Exportar requerimientos...
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-10 min-w-0 flex-1 justify-start px-3 text-left font-normal"
          onClick={onOpenSearch}
        >
          <SearchIcon className="size-4 text-muted-foreground" />
          <span className={searchQuery ? 'min-w-0 flex-1 truncate' : 'min-w-0 flex-1 truncate text-muted-foreground'}>
            {searchQuery || 'Buscar...'}
          </span>
          <KbdGroup className="ml-auto hidden xl:inline-flex">{searchQuery ? <Kbd>Esc</Kbd> : <Kbd>F</Kbd>}</KbdGroup>
        </Button>
      </div>
    </SidebarHeader>
  );
}

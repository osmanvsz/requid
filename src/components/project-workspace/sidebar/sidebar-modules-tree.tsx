import { ChevronRightIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';

import { Button } from '#/components/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '#/components/ui/context-menu';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '#/components/ui/collapsible';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '#/components/ui/sidebar';
import type { ProjectModuleNode } from '../types';

interface SidebarModulesTreeProps {
  visibleRootModules: ProjectModuleNode[];
  modulesById: Record<string, ProjectModuleNode>;
  expandedModuleIds: string[];
  focusedSubmoduleId: string | null;
  onCreateRootModule: () => void;
  onCreateSubmodule: (parentId: string) => void;
  onRenameModule: (moduleId: string) => void;
  onDeleteModule: (moduleId: string) => void;
  onSelectModule: (moduleId: string) => void;
  onFocusSubmodule: (moduleId: string, submoduleId: string) => void;
  onSetExpandedModule: (moduleId: string, open: boolean) => void;
}

export function SidebarModulesTree({
  visibleRootModules,
  modulesById,
  expandedModuleIds,
  focusedSubmoduleId,
  onCreateRootModule,
  onCreateSubmodule,
  onRenameModule,
  onDeleteModule,
  onSelectModule,
  onFocusSubmodule,
  onSetExpandedModule,
}: SidebarModulesTreeProps) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel className="flex items-center justify-between gap-2">
        <span>Módulos</span>
        <Button variant="ghost" size="icon-xs" onClick={onCreateRootModule}>
          <PlusIcon />
          <span className="sr-only">Nuevo módulo</span>
        </Button>
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {visibleRootModules.map((moduleNode) => {
            const isExpanded = expandedModuleIds.includes(moduleNode.id);

            return (
              <Collapsible
                key={moduleNode.id}
                asChild
                open={isExpanded}
                onOpenChange={(open) => onSetExpandedModule(moduleNode.id, open)}
                className="group/collapsible"
              >
                <SidebarMenuItem>
                  <ContextMenu>
                    <ContextMenuTrigger asChild>
                      <CollapsibleTrigger asChild>
                        <SidebarMenuButton onClick={() => onSelectModule(moduleNode.id)}>
                          <span className="truncate">{moduleNode.name}</span>
                          <ChevronRightIcon className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                        </SidebarMenuButton>
                      </CollapsibleTrigger>
                    </ContextMenuTrigger>
                    <ContextMenuContent className="w-52">
                      <ContextMenuItem onClick={() => onCreateSubmodule(moduleNode.id)}>
                        <PlusIcon data-icon="inline-start" />
                        Agregar submódulo
                      </ContextMenuItem>
                      <ContextMenuSeparator />
                      <ContextMenuItem onClick={() => onRenameModule(moduleNode.id)}>
                        <PencilIcon data-icon="inline-start" />
                        Renombrar módulo
                      </ContextMenuItem>
                      <ContextMenuSeparator />
                      <ContextMenuItem variant="destructive" onClick={() => onDeleteModule(moduleNode.id)}>
                        <Trash2Icon data-icon="inline-start" />
                        Eliminar módulo
                      </ContextMenuItem>
                    </ContextMenuContent>
                  </ContextMenu>

                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {moduleNode.childIds
                        .map((id) => modulesById[id])
                        .map((submodule) => (
                          <SidebarMenuSubItem key={submodule.id}>
                            <ContextMenu>
                              <ContextMenuTrigger asChild>
                                <SidebarMenuSubButton
                                  isActive={focusedSubmoduleId === submodule.id}
                                  onClick={() => onFocusSubmodule(moduleNode.id, submodule.id)}
                                >
                                  <span className="truncate">{submodule.name}</span>
                                </SidebarMenuSubButton>
                              </ContextMenuTrigger>
                              <ContextMenuContent className="w-52">
                                <ContextMenuItem onClick={() => onRenameModule(submodule.id)}>
                                  <PencilIcon data-icon="inline-start" />
                                  Renombrar submódulo
                                </ContextMenuItem>
                                <ContextMenuSeparator />
                                <ContextMenuItem variant="destructive" onClick={() => onDeleteModule(submodule.id)}>
                                  <Trash2Icon data-icon="inline-start" />
                                  Eliminar submódulo
                                </ContextMenuItem>
                              </ContextMenuContent>
                            </ContextMenu>
                          </SidebarMenuSubItem>
                        ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

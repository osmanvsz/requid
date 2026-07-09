'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs';
import { WorkspaceSyncIndicator } from '#/components/project-workspace/WorkspaceSyncIndicator';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';

import { AssistantPanel } from './assistant/assistant-panel';
import { EditorPanel } from './editor/editor-panel';
import UserMenu from '#/components/userMenu';
import { Link } from '@tanstack/react-router';

type WorkspaceRightPanelProps = {
  detailOnlyAssistant?: boolean;
};

export function ProjectWorkspaceRightPanel({ detailOnlyAssistant = false }: WorkspaceRightPanelProps) {
  const openedRequirementId = useProjectWorkspaceStore((state) => state.openedRequirementId);
  const rightPanelTab = useProjectWorkspaceStore((state) => state.rightPanelTab);
  const setRightPanelTab = useProjectWorkspaceStore((state) => state.setRightPanelTab);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-card/65 backdrop-blur-sm">
      <div className="flex min-w-0 items-center justify-between gap-3 border-b px-5 py-4">
        <Link to="/" className="text-lg font-medium text-foreground shadow-xs hover:text-primary">
          Requid
        </Link>
        <div className="flex shrink-0 items-center gap-3">
          <WorkspaceSyncIndicator />
          <UserMenu />
        </div>
      </div>

      {detailOnlyAssistant || openedRequirementId ? (
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
          <AssistantPanel />
        </div>
      ) : (
        <Tabs
          value={rightPanelTab}
          onValueChange={(value) => setRightPanelTab(value as 'editor' | 'assistant')}
          className="min-h-0 min-w-0 flex-1 overflow-hidden"
        >
          <div className="min-w-0 border-b px-4 py-3">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="editor">Editor</TabsTrigger>
              <TabsTrigger value="assistant">Asistente</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="editor" className="min-h-0 min-w-0 flex-1 overflow-hidden">
            <EditorPanel />
          </TabsContent>
          <TabsContent value="assistant" className="min-h-0 min-w-0 flex-1 overflow-hidden">
            <AssistantPanel />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

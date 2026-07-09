'use client';

import { createContext, useContext, useRef } from 'react';
import { useStore } from 'zustand';

import { createProjectWorkspaceStore } from '#/lib/project-workspace/store/create-project-workspace-store';
import type { WorkspaceStore } from '#/lib/project-workspace/store/create-project-workspace-store';
import type { ProjectWorkspaceData } from '#/components/project-workspace/types';

const WorkspaceStoreContext = createContext<ReturnType<typeof createProjectWorkspaceStore> | null>(null);

export function ProjectWorkspaceProvider({
  workspace,
  children,
}: {
  workspace: ProjectWorkspaceData;
  children: React.ReactNode;
}) {
  const storeRef = useRef<ReturnType<typeof createProjectWorkspaceStore> | null>(null);

  if (!storeRef.current) {
    storeRef.current = createProjectWorkspaceStore(workspace);
  }

  return <WorkspaceStoreContext.Provider value={storeRef.current}>{children}</WorkspaceStoreContext.Provider>;
}

export function useProjectWorkspaceStore<T>(selector: (state: WorkspaceStore) => T) {
  const store = useContext(WorkspaceStoreContext);

  if (!store) {
    throw new Error('useProjectWorkspaceStore must be used within the provider.');
  }

  return useStore(store, selector);
}

export function useProjectWorkspaceStoreApi() {
  const store = useContext(WorkspaceStoreContext);

  if (!store) {
    throw new Error('useProjectWorkspaceStoreApi must be used within the provider.');
  }

  return store;
}

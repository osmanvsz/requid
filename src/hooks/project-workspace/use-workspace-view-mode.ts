'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

const WORKSPACE_VIEW_MODE_STORAGE_KEY = 'project-workspace:view-mode:v1';

type ViewModePreferences = Record<string, string | undefined>;

function readPreferences(): ViewModePreferences {
  if (typeof window === 'undefined') {
    return {};
  }

  try {
    const raw = window.localStorage.getItem(WORKSPACE_VIEW_MODE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ViewModePreferences) : {};
  } catch {
    return {};
  }
}

function writePreferences(preferences: ViewModePreferences) {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(WORKSPACE_VIEW_MODE_STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Ignore private-mode and quota failures. The selected view still works for the current render.
  }
}

export function useWorkspaceViewMode<TMode extends string>(
  scope: string,
  defaultMode: TMode,
  allowedModes: readonly TMode[],
) {
  const allowedModeSet = useMemo(() => new Set<TMode>(allowedModes), [allowedModes]);
  const [mode, setModeState] = useState<TMode>(defaultMode);

  useEffect(() => {
    const storedMode = readPreferences()[scope];
    if (storedMode && allowedModeSet.has(storedMode as TMode)) {
      setModeState(storedMode as TMode);
    } else {
      setModeState(defaultMode);
    }
  }, [allowedModeSet, defaultMode, scope]);

  const setMode = useCallback(
    (nextMode: TMode) => {
      if (!allowedModeSet.has(nextMode)) {
        return;
      }

      setModeState(nextMode);
      writePreferences({
        ...readPreferences(),
        [scope]: nextMode,
      });
    },
    [allowedModeSet, scope],
  );

  return [mode, setMode] as const;
}

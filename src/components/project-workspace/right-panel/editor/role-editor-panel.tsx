'use client';

import { useEffect, useState } from 'react';

import { Badge } from '#/components/ui/badge';
import { Button } from '#/components/ui/button';
import { Field, FieldContent, FieldGroup, FieldLabel } from '#/components/ui/field';
import { ScrollArea } from '#/components/ui/scroll-area';
import { Textarea } from '#/components/ui/textarea';
import { useWorkspaceSync, workspaceSyncKeys } from '#/hooks/project-workspace/use-workspace-sync';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';

export function RoleEditorPanel({ roleId }: { roleId: string | null }) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const updateRoleInStore = useProjectWorkspaceStore((state) => state.updateRole);
  const [nameDraft, setNameDraft] = useState('');
  const [objectiveDraft, setObjectiveDraft] = useState('');
  const { enqueueChange, flushEntity, getEntityState } = useWorkspaceSync();
  const role = roleId ? workspace.rolesById[roleId] : null;

  useEffect(() => {
    if (!role) {
      setNameDraft('');
      setObjectiveDraft('');
      return;
    }

    setNameDraft(role.name);
    setObjectiveDraft(role.objective);
  }, [role]);

  if (!role) {
    return null;
  }

  const entityKey = workspaceSyncKeys.role(role.id);
  const syncState = getEntityState(entityKey);
  const queueRoleUpdate = (nextName: string, nextObjective: string) => {
    updateRoleInStore(role.id, {
      name: nextName,
      objective: nextObjective,
    });

    if (!nextName.trim() || !nextObjective.trim()) {
      return;
    }

    enqueueChange({
      entityKey,
      scope: 'roles',
      operation: {
        type: 'role.update',
        roleId: role.id,
        input: {
          name: nextName,
          objective: nextObjective,
        },
      },
    });
  };

  return (
    <ScrollArea className="h-full">
      <div className="flex flex-col gap-5 px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Rol</p>
            <h2 className="mt-1 text-lg font-semibold">{role.name}</h2>
          </div>
          <Badge variant="outline">
            {syncState.status === 'saving'
              ? 'Guardando...'
              : syncState.status === 'saved'
                ? 'Guardado'
                : syncState.status === 'dirty'
                  ? 'Pendiente'
                  : syncState.status === 'error' || syncState.status === 'conflict'
                    ? 'Error al guardar'
                    : 'Sin cambios'}
          </Badge>
        </div>

        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="role-name">Nombre</FieldLabel>
            <FieldContent>
              <Textarea
                id="role-name"
                rows={2}
                value={nameDraft}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setNameDraft(nextValue);
                  queueRoleUpdate(nextValue, objectiveDraft);
                }}
                onBlur={() => void flushEntity(entityKey)}
              />
            </FieldContent>
          </Field>
          <Field>
            <FieldLabel htmlFor="role-objective">Descripción</FieldLabel>
            <FieldContent>
              <Textarea
                id="role-objective"
                rows={4}
                value={objectiveDraft}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setObjectiveDraft(nextValue);
                  queueRoleUpdate(nameDraft, nextValue);
                }}
                onBlur={() => void flushEntity(entityKey)}
              />
            </FieldContent>
          </Field>
        </FieldGroup>

        <Button
          variant="outline"
          disabled={syncState.status !== 'dirty' && syncState.status !== 'error' && syncState.status !== 'conflict'}
          onClick={() => void flushEntity(entityKey)}
        >
          Guardar ahora
        </Button>
      </div>
    </ScrollArea>
  );
}

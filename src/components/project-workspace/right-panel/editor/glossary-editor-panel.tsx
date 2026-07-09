'use client';

import { useEffect, useState } from 'react';

import { Badge } from '#/components/ui/badge';
import { Button } from '#/components/ui/button';
import { Field, FieldContent, FieldGroup, FieldLabel } from '#/components/ui/field';
import { ScrollArea } from '#/components/ui/scroll-area';
import { Textarea } from '#/components/ui/textarea';
import { useWorkspaceSync, workspaceSyncKeys } from '#/hooks/project-workspace/use-workspace-sync';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';

export function GlossaryEditorPanel({ glossaryTermId }: { glossaryTermId: string | null }) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const updateGlossaryTermInStore = useProjectWorkspaceStore((state) => state.updateGlossaryTerm);
  const [termDraft, setTermDraft] = useState('');
  const [definitionDraft, setDefinitionDraft] = useState('');
  const { enqueueChange, flushEntity, getEntityState } = useWorkspaceSync();
  const term = glossaryTermId ? workspace.glossaryTermsById[glossaryTermId] : null;

  useEffect(() => {
    if (!term) {
      setTermDraft('');
      setDefinitionDraft('');
      return;
    }

    setTermDraft(term.term);
    setDefinitionDraft(term.definition);
  }, [term]);

  if (!term) {
    return null;
  }

  const entityKey = workspaceSyncKeys.glossaryTerm(term.id);
  const syncState = getEntityState(entityKey);
  const queueGlossaryTermUpdate = (nextTerm: string, nextDefinition: string) => {
    updateGlossaryTermInStore(term.id, {
      term: nextTerm,
      definition: nextDefinition,
    });

    if (!nextTerm.trim() || !nextDefinition.trim()) {
      return;
    }

    enqueueChange({
      entityKey,
      scope: 'glossary',
      operation: {
        type: 'glossaryTerm.update',
        glossaryTermId: term.id,
        input: {
          term: nextTerm,
          definition: nextDefinition,
        },
      },
    });
  };

  return (
    <ScrollArea className="h-full">
      <div className="flex flex-col gap-5 px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Glosario</p>
            <h2 className="mt-1 text-lg font-semibold">{term.term}</h2>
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
            <FieldLabel htmlFor="glossary-term">Término</FieldLabel>
            <FieldContent>
              <Textarea
                id="glossary-term"
                rows={2}
                value={termDraft}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setTermDraft(nextValue);
                  queueGlossaryTermUpdate(nextValue, definitionDraft);
                }}
                onBlur={() => void flushEntity(entityKey)}
              />
            </FieldContent>
          </Field>
          <Field>
            <FieldLabel htmlFor="glossary-definition">Definición</FieldLabel>
            <FieldContent>
              <Textarea
                id="glossary-definition"
                rows={5}
                value={definitionDraft}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setDefinitionDraft(nextValue);
                  queueGlossaryTermUpdate(termDraft, nextValue);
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

'use client';

import { useEffect, useRef, useState } from 'react';
import { Link2Icon } from 'lucide-react';

import { BusinessRequirementQualityAnalysisPanel } from '#/components/project-workspace/RequirementQualityAnalysisPanel';
import { Badge } from '#/components/ui/badge';
import { Button } from '#/components/ui/button';
import { Card, CardContent } from '#/components/ui/card';
import { Checkbox } from '#/components/ui/checkbox';
import { Field, FieldContent, FieldGroup, FieldLabel, FieldTitle } from '#/components/ui/field';
import { ScrollArea } from '#/components/ui/scroll-area';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '#/components/ui/sheet';
import { Separator } from '#/components/ui/separator';
import { Textarea } from '#/components/ui/textarea';
import { useWorkspaceSync, workspaceSyncKeys } from '#/hooks/project-workspace/use-workspace-sync';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';

import EditorSelect from './editor-select';

export function BusinessRequirementEditorPanel({ businessRequirementId }: { businessRequirementId: string | null }) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const updateBusinessRequirementInStore = useProjectWorkspaceStore((state) => state.updateBusinessRequirement);
  const { enqueueChange, flushEntity, getEntityState } = useWorkspaceSync();
  const [titleDraft, setTitleDraft] = useState('');
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [priorityDraft, setPriorityDraft] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | null>(null);
  const [riskDraft, setRiskDraft] = useState<'LOW' | 'MEDIUM' | 'HIGH' | null>(null);
  const [categoryIdDraft, setCategoryIdDraft] = useState<string | null>(null);
  const [sourceTypeIdDraft, setSourceTypeIdDraft] = useState<string | null>(null);
  const [scopeAreaIdsDraft, setScopeAreaIdsDraft] = useState<string[]>([]);
  const [stateDraft, setStateDraft] = useState<'PROPOSED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED'>('PROPOSED');
  const [relatedRequirementsSheetOpen, setRelatedRequirementsSheetOpen] = useState(false);
  const businessRequirement = businessRequirementId ? workspace.businessRequirementsById[businessRequirementId] : null;
  const lastSyncedIdRef = useRef<string | null>(null);
  const userEditedFieldsRef = useRef({ title: false, category: false });

  useEffect(() => {
    if (!businessRequirement) {
      lastSyncedIdRef.current = null;
      userEditedFieldsRef.current = { title: false, category: false };
      return;
    }

    const isNewSelection = lastSyncedIdRef.current !== businessRequirement.id;
    if (isNewSelection) {
      lastSyncedIdRef.current = businessRequirement.id;
      userEditedFieldsRef.current = { title: false, category: false };
      setRelatedRequirementsSheetOpen(false);
      setTitleDraft(businessRequirement.title ?? '');
      setDescriptionDraft(businessRequirement.description);
      setPriorityDraft(businessRequirement.priority);
      setRiskDraft(businessRequirement.risk);
      setCategoryIdDraft(businessRequirement.categoryId);
      setSourceTypeIdDraft(businessRequirement.sourceTypeId);
      setScopeAreaIdsDraft(businessRequirement.scopeAreaIds);
      setStateDraft(businessRequirement.state);
      return;
    }

    if (!userEditedFieldsRef.current.title) {
      setTitleDraft(businessRequirement.title ?? '');
    }

    if (!userEditedFieldsRef.current.category) {
      setCategoryIdDraft(businessRequirement.categoryId);
    }
  }, [businessRequirement]);

  if (!businessRequirementId || !businessRequirement) {
    return null;
  }

  const entityKey = workspaceSyncKeys.businessRequirement(businessRequirement.id);
  const syncState = getEntityState(entityKey);
  const includedScopeAreas = workspace.businessRequirementCatalogs.scopeAreas.filter(
    (scopeArea) => scopeArea.kind === 'INCLUDED',
  );
  const queueBusinessRequirementUpdate = (nextDraft: {
    title: string;
    description: string;
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | null;
    risk: 'LOW' | 'MEDIUM' | 'HIGH' | null;
    categoryId: string | null;
    sourceTypeId: string | null;
    scopeAreaIds: string[];
    state: 'PROPOSED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
  }) => {
    const title = nextDraft.title.trim() || null;
    updateBusinessRequirementInStore(businessRequirement.id, {
      title,
      description: nextDraft.description,
      text: nextDraft.description,
      priority: nextDraft.priority,
      risk: nextDraft.risk,
      categoryId: nextDraft.categoryId,
      sourceTypeId: nextDraft.sourceTypeId,
      scopeAreaIds: nextDraft.scopeAreaIds,
      scopeLabels: workspace.businessRequirementCatalogs.scopeAreas
        .filter((scopeArea) => nextDraft.scopeAreaIds.includes(scopeArea.id))
        .map((scopeArea) => scopeArea.description),
      state: nextDraft.state,
    });

    if (!nextDraft.description.trim()) {
      return;
    }

    enqueueChange({
      entityKey,
      scope: 'businessRequirements',
      operation: {
        type: 'businessRequirement.update',
        businessRequirementId: businessRequirement.id,
        baseVersion: businessRequirement.version,
        input: {
          title,
          description: nextDraft.description,
          priority: nextDraft.priority,
          risk: nextDraft.risk,
          categoryId: nextDraft.categoryId,
          sourceTypeId: nextDraft.sourceTypeId,
          scopeAreaIds: nextDraft.scopeAreaIds,
          state: nextDraft.state,
        },
      },
    });
  };

  const derivedRequirementSummaries = businessRequirement.derivedRequirementSummaries;
  const derivedRequirementCount = derivedRequirementSummaries.length;

  return (
    <>
      <ScrollArea className="h-full">
        <div className="flex flex-col gap-5 px-4 py-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Requerimiento de negocio</p>
              <div className="flex items-center justify-between gap-2">
                <h2 className="mt-1 text-lg font-semibold">{businessRequirement.code}</h2>
                <Badge variant="outline">
                  {syncState.status === 'saving'
                    ? 'Guardando...'
                    : syncState.status === 'saved'
                      ? 'Guardado'
                      : syncState.status === 'dirty'
                        ? 'Pendiente'
                        : syncState.status === 'error' || syncState.status === 'conflict'
                          ? 'Error al guardar'
                          : 'Guardado'}
                </Badge>
              </div>
            </div>
          </div>

          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="business-title">Título</FieldLabel>
              <FieldContent>
                <Textarea
                  id="business-title"
                  rows={2}
                  value={titleDraft}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    userEditedFieldsRef.current.title = true;
                    setTitleDraft(nextValue);
                    queueBusinessRequirementUpdate({
                      title: nextValue,
                      description: descriptionDraft,
                      priority: priorityDraft,
                      risk: riskDraft,
                      categoryId: categoryIdDraft,
                      sourceTypeId: sourceTypeIdDraft,
                      scopeAreaIds: scopeAreaIdsDraft,
                      state: stateDraft,
                    });
                  }}
                  onBlur={() => void flushEntity(entityKey)}
                />
              </FieldContent>
            </Field>
            <Field>
              <FieldLabel htmlFor="business-text">Descripción</FieldLabel>
              <FieldContent>
                <Textarea
                  id="business-text"
                  rows={5}
                  value={descriptionDraft}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    setDescriptionDraft(nextValue);
                    queueBusinessRequirementUpdate({
                      title: titleDraft,
                      description: nextValue,
                      priority: priorityDraft,
                      risk: riskDraft,
                      categoryId: categoryIdDraft,
                      sourceTypeId: sourceTypeIdDraft,
                      scopeAreaIds: scopeAreaIdsDraft,
                      state: stateDraft,
                    });
                  }}
                  onBlur={() => void flushEntity(entityKey)}
                />
              </FieldContent>
            </Field>
          </FieldGroup>

          <Separator />

          <FieldGroup>
            <div className="grid grid-cols-2 gap-3">
              <EditorSelect
                label="Prioridad"
                value={priorityDraft ?? 'none'}
                options={[
                  { value: 'none', label: 'Sin prioridad' },
                  { value: 'LOW', label: 'Baja' },
                  { value: 'MEDIUM', label: 'Media' },
                  { value: 'HIGH', label: 'Alta' },
                  { value: 'CRITICAL', label: 'Crítica' },
                ]}
                onValueChange={(value) => {
                  const nextValue = value === 'none' ? null : (value as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL');
                  setPriorityDraft(nextValue);
                  queueBusinessRequirementUpdate({
                    title: titleDraft,
                    description: descriptionDraft,
                    priority: nextValue,
                    risk: riskDraft,
                    categoryId: categoryIdDraft,
                    sourceTypeId: sourceTypeIdDraft,
                    scopeAreaIds: scopeAreaIdsDraft,
                    state: stateDraft,
                  });
                }}
              />
              <EditorSelect
                label="Riesgo"
                value={riskDraft ?? 'none'}
                options={[
                  { value: 'none', label: 'Sin riesgo' },
                  { value: 'LOW', label: 'Bajo' },
                  { value: 'MEDIUM', label: 'Medio' },
                  { value: 'HIGH', label: 'Alto' },
                ]}
                onValueChange={(value) => {
                  const nextValue = value === 'none' ? null : (value as 'LOW' | 'MEDIUM' | 'HIGH');
                  setRiskDraft(nextValue);
                  queueBusinessRequirementUpdate({
                    title: titleDraft,
                    description: descriptionDraft,
                    priority: priorityDraft,
                    risk: nextValue,
                    categoryId: categoryIdDraft,
                    sourceTypeId: sourceTypeIdDraft,
                    scopeAreaIds: scopeAreaIdsDraft,
                    state: stateDraft,
                  });
                }}
              />
              <EditorSelect
                label="Categoría"
                value={categoryIdDraft ?? 'auto'}
                options={[
                  { value: 'auto', label: 'Asignar automáticamente' },
                  ...workspace.businessRequirementCatalogs.categories.map((category) => ({
                    value: category.id,
                    label: category.name,
                  })),
                ]}
                onValueChange={(value) => {
                  const nextValue = value === 'auto' ? null : value;
                  userEditedFieldsRef.current.category = true;
                  setCategoryIdDraft(nextValue);
                  queueBusinessRequirementUpdate({
                    title: titleDraft,
                    description: descriptionDraft,
                    priority: priorityDraft,
                    risk: riskDraft,
                    categoryId: nextValue,
                    sourceTypeId: sourceTypeIdDraft,
                    scopeAreaIds: scopeAreaIdsDraft,
                    state: stateDraft,
                  });
                }}
              />
              <EditorSelect
                label="Fuente"
                value={sourceTypeIdDraft ?? 'none'}
                options={[
                  { value: 'none', label: 'Sin fuente' },
                  ...workspace.businessRequirementCatalogs.sourceTypes.map((sourceType) => ({
                    value: sourceType.id,
                    label: sourceType.name,
                  })),
                ]}
                onValueChange={(value) => {
                  const nextValue = value === 'none' ? null : value;
                  setSourceTypeIdDraft(nextValue);
                  queueBusinessRequirementUpdate({
                    title: titleDraft,
                    description: descriptionDraft,
                    priority: priorityDraft,
                    risk: riskDraft,
                    categoryId: categoryIdDraft,
                    sourceTypeId: nextValue,
                    scopeAreaIds: scopeAreaIdsDraft,
                    state: stateDraft,
                  });
                }}
              />
            </div>

            <EditorSelect
              label="Estado"
              value={stateDraft}
              options={workspace.businessRequirementCatalogs.states.map((stateOption) => ({
                value: stateOption.value,
                label: stateOption.label,
              }))}
              onValueChange={(value) => {
                const nextValue = value as 'PROPOSED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
                setStateDraft(nextValue);
                queueBusinessRequirementUpdate({
                  title: titleDraft,
                  description: descriptionDraft,
                  priority: priorityDraft,
                  risk: riskDraft,
                  categoryId: categoryIdDraft,
                  sourceTypeId: sourceTypeIdDraft,
                  scopeAreaIds: scopeAreaIdsDraft,
                  state: nextValue,
                });
              }}
            />
          </FieldGroup>

          <Separator />

          <FieldGroup>
            <Field>
              <FieldTitle>Alcance</FieldTitle>
              {includedScopeAreas.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hay elementos de alcance incluido en el proyecto.</p>
              ) : null}
            </Field>

            {includedScopeAreas.length > 0 ? (
              <div className="space-y-2">
                {includedScopeAreas.map((scopeArea) => {
                  const checked = scopeAreaIdsDraft.includes(scopeArea.id);

                  return (
                    <label
                      key={scopeArea.id}
                      className="flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2 text-sm transition-colors hover:bg-muted/40"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(value) => {
                          const nextScopeAreaIds = value
                            ? [...scopeAreaIdsDraft, scopeArea.id]
                            : scopeAreaIdsDraft.filter((scopeAreaId) => scopeAreaId !== scopeArea.id);
                          setScopeAreaIdsDraft(nextScopeAreaIds);
                          queueBusinessRequirementUpdate({
                            title: titleDraft,
                            description: descriptionDraft,
                            priority: priorityDraft,
                            risk: riskDraft,
                            categoryId: categoryIdDraft,
                            sourceTypeId: sourceTypeIdDraft,
                            scopeAreaIds: nextScopeAreaIds,
                            state: stateDraft,
                          });
                        }}
                      />
                      <span className="leading-5">{scopeArea.description}</span>
                    </label>
                  );
                })}
              </div>
            ) : null}
          </FieldGroup>

          <Separator />

          <BusinessRequirementQualityAnalysisPanel businessRequirementId={businessRequirement.id} />

          <Separator />

          <FieldGroup>
            <Field orientation="horizontal">
              <FieldTitle>Requerimientos derivados</FieldTitle>
              <span className="text-sm text-muted-foreground">{derivedRequirementCount}</span>
            </Field>

            {derivedRequirementCount === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-dashed bg-muted/20 px-3 py-3 text-sm text-muted-foreground">
                <Link2Icon className="size-4 shrink-0 opacity-70" />
                <span>No hay requerimientos derivados.</span>
              </div>
            ) : (
              <Button type="button" variant="outline" onClick={() => setRelatedRequirementsSheetOpen(true)}>
                Ver requerimientos derivados
              </Button>
            )}
          </FieldGroup>
        </div>
      </ScrollArea>

      {derivedRequirementCount > 0 ? (
        <Sheet open={relatedRequirementsSheetOpen} onOpenChange={setRelatedRequirementsSheetOpen}>
          <SheetContent side="right" className="flex h-full min-h-0 w-full flex-col gap-0 border-l p-0 sm:max-w-md">
            <SheetHeader className="shrink-0 space-y-1 border-b px-4 py-4 text-left">
              <SheetTitle className="text-lg">Requerimientos relacionados</SheetTitle>
              <SheetDescription>
                Requerimientos del sistema vinculados a{' '}
                <span className="font-medium text-foreground">{businessRequirement.code}</span>.
              </SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {derivedRequirementSummaries.map((requirement) => (
                <Card key={requirement.id} className="border-border/80 shadow-none">
                  <CardContent className="space-y-2 px-4 py-4">
                    <div className="text-sm font-semibold leading-snug">
                      <span className="text-muted-foreground">{requirement.code ?? 'Sin código'}</span>
                      <span className="font-normal text-muted-foreground"> · </span>
                      <span className="text-foreground">{requirement.title ?? 'Sin título'}</span>
                    </div>
                    {requirement.description.trim() ? (
                      <p className="text-sm leading-relaxed text-muted-foreground">{requirement.description}</p>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>

            <SheetFooter className="shrink-0 border-t bg-muted/20 px-4 py-4 sm:flex-row sm:justify-end">
              <SheetClose asChild>
                <Button type="button" variant="secondary" className="w-full sm:w-auto">
                  Cerrar
                </Button>
              </SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ) : null}
    </>
  );
}

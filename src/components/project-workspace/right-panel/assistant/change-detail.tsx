import type { AssistantProposalChange } from './types';
import { Badge } from '#/components/ui/badge';
import { ScrollArea } from '#/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '#/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '#/components/ui/alert';
import { AlertTriangleIcon, FileDiffIcon, ListChecksIcon } from 'lucide-react';
import { changeStatusLabels } from './types';
import { statusVariant } from './utils';
import {
  buildHeadline,
  buildReevaluateMessage,
  buildSnapshotRows,
  computeMeaningfulDiff,
  getOperationKind,
} from './field-presentation';
import type { MeaningfulDiffRow, ProposalLabelResolver, SnapshotRow } from './field-presentation';

function EntitySnapshot({ title, description, rows }: { title: string; description: string; rows: SnapshotRow[] }) {
  const displayRows = rows.filter((row) => row.text.trim().length > 0);

  if (displayRows.length === 0) {
    return (
      <Alert>
        <FileDiffIcon data-icon="inline-start" />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>{description}</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-md border bg-card">
      <div className="border-b bg-muted/30 px-4 py-3">
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
      </div>
      <div className="divide-y">
        {displayRows.map((row) => (
          <div key={row.key} className="grid min-w-0 grid-cols-1 gap-1 px-4 py-3 text-sm sm:grid-cols-[12rem_1fr]">
            <p className="wrap-break-word font-medium text-muted-foreground">{row.label}</p>
            <p className="wrap-break-word whitespace-pre-wrap leading-6">{row.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function DiffBlockCards({ rows }: { rows: MeaningfulDiffRow[] }) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {rows.map((row) => (
        <div key={row.key} className="rounded-md border bg-card p-4">
          <p className="wrap-break-word text-sm font-semibold">{row.label}</p>
          <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs tracking-wide text-muted-foreground uppercase">Antes</p>
              <p className="mt-1 wrap-break-word whitespace-pre-wrap text-sm text-muted-foreground leading-6">
                {row.beforeText}
              </p>
            </div>
            <div>
              <p className="text-xs tracking-wide text-muted-foreground uppercase">Después</p>
              <p className="mt-1 wrap-break-word whitespace-pre-wrap text-sm leading-6">{row.afterText}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function DiffTable({ rows }: { rows: MeaningfulDiffRow[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-44">Campo</TableHead>
          <TableHead>Antes</TableHead>
          <TableHead>Después</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.key}>
            <TableCell className="wrap-break-word whitespace-normal font-medium">{row.label}</TableCell>
            <TableCell className="wrap-break-word whitespace-pre-wrap text-muted-foreground">
              {row.beforeText}
            </TableCell>
            <TableCell className="wrap-break-word whitespace-pre-wrap">{row.afterText}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function ChangeDetail({
  change,
  labelResolver,
  showRaw = false,
}: {
  change: AssistantProposalChange | null;
  labelResolver: ProposalLabelResolver;
  showRaw?: boolean;
}) {
  if (!change) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-sm text-muted-foreground">
        Selecciona un cambio para ver el detalle.
      </div>
    );
  }

  const headline = buildHeadline(change, labelResolver);
  const kind = getOperationKind(change.operationType);

  const mainBody = (() => {
    if (showRaw) {
      return (
        <pre className="max-h-[620px] min-w-0 overflow-auto whitespace-pre-wrap wrap-break-word rounded-md border bg-muted/30 p-4 text-xs leading-6">
          {JSON.stringify(
            {
              operation: change.operation,
              before: change.before,
              after: change.after,
            },
            null,
            2,
          )}
        </pre>
      );
    }

    if (kind === 'reevaluate') {
      return (
        <Alert>
          <FileDiffIcon data-icon="inline-start" />
          <AlertTitle>Reevaluación de calidad</AlertTitle>
          <AlertDescription>{buildReevaluateMessage(change)}</AlertDescription>
        </Alert>
      );
    }

    if (kind === 'create') {
      const snapshotRows = buildSnapshotRows(change, 'after', labelResolver);
      return (
        <EntitySnapshot
          title="Elemento nuevo"
          description="Estos son los datos que se crearán al aplicar el cambio."
          rows={snapshotRows}
        />
      );
    }

    if (kind === 'delete') {
      const snapshotRows = buildSnapshotRows(change, 'before', labelResolver);
      return (
        <>
          <Alert variant="destructive">
            <AlertTriangleIcon data-icon="inline-start" />
            <AlertTitle>Eliminación propuesta</AlertTitle>
            <AlertDescription>
              Revisa el impacto antes de aplicar este cambio; puede remover elementos asociados.
            </AlertDescription>
          </Alert>
          <EntitySnapshot
            title="Elemento a eliminar"
            description="Estos son los datos actuales del elemento que se eliminará."
            rows={snapshotRows}
          />
        </>
      );
    }

    const diffRows = computeMeaningfulDiff(change, labelResolver);
    if (diffRows.length === 0) {
      return (
        <Alert>
          <FileDiffIcon data-icon="inline-start" />
          <AlertTitle>Sin diferencias relevantes</AlertTitle>
          <AlertDescription>
            Este cambio no modifica campos visibles para revisión o solo incluye valores sin cambios.
          </AlertDescription>
        </Alert>
      );
    }

    const useCompactTable =
      diffRows.length > 0 && diffRows.every((row) => row.mode === 'inline') && diffRows.length <= 4;

    return useCompactTable ? <DiffTable rows={diffRows} /> : <DiffBlockCards rows={diffRows} />;
  })();

  return (
    <ScrollArea className="h-full min-w-0">
      <div className="flex min-w-0 flex-col gap-4 overflow-x-hidden p-5">
        <div className="flex min-w-0 items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="wrap-break-word text-base font-semibold">{change.title}</p>
            <p className="mt-1 wrap-break-word text-sm leading-6 text-muted-foreground">{change.summary}</p>
            <p className="mt-3 wrap-break-word text-sm font-medium text-foreground">{headline}</p>
          </div>
          <Badge className="shrink-0" variant={statusVariant(change.status)}>
            {changeStatusLabels[change.status]}
          </Badge>
        </div>

        {change.error ? (
          <Alert variant="destructive">
            <AlertTriangleIcon data-icon="inline-start" />
            <AlertTitle>No se pudo aplicar</AlertTitle>
            <AlertDescription>{change.error}</AlertDescription>
          </Alert>
        ) : null}

        {change.dependsOnChangeIds.length > 0 ? (
          <Alert>
            <ListChecksIcon data-icon="inline-start" />
            <AlertTitle>Cambio dependiente</AlertTitle>
            <AlertDescription>
              Se aplicará después de sus cambios previos dentro de la misma propuesta.
            </AlertDescription>
          </Alert>
        ) : null}

        {mainBody}
      </div>
    </ScrollArea>
  );
}

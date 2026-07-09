'use client';

import { useEffect, useState } from 'react';
import { FileOutputIcon, FileSpreadsheetIcon } from 'lucide-react';

import { Button } from '#/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '#/components/ui/field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '#/components/ui/select';
import { Spinner } from '#/components/ui/spinner';
import { Switch } from '#/components/ui/switch';
import type { ProjectExportFormat, ProjectExportOptions } from '#/lib/project-workspace/export';

export function ExportOptionsDialog({
  open,
  onOpenChange,
  onExport,
  exportingFormat,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExport: (format: ProjectExportFormat, options: ProjectExportOptions) => void | Promise<void>;
  exportingFormat: ProjectExportFormat | null;
}) {
  const [format, setFormat] = useState<ProjectExportFormat>('pdf');
  const [includeQuality, setIncludeQuality] = useState(true);

  useEffect(() => {
    if (open) {
      setFormat('pdf');
      setIncludeQuality(true);
    }
  }, [open]);

  const isExporting = exportingFormat !== null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="border-b px-6 py-5">
          <DialogTitle>Opciones de exportacion</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-6 px-6 py-5">
          <Field>
            <FieldLabel htmlFor="export-format-select">Formato</FieldLabel>
            <Select
              value={format}
              onValueChange={(value) => setFormat(value as ProjectExportFormat)}
              disabled={isExporting}
            >
              <SelectTrigger id="export-format-select" className="mt-2 w-full min-w-0" size="default">
                <SelectValue placeholder="Selecciona un formato" />
              </SelectTrigger>
              <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
                <SelectItem value="pdf">
                  <FileOutputIcon />
                  PDF
                </SelectItem>
                <SelectItem value="csv">
                  <FileSpreadsheetIcon />
                  CSV
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <Field className="rounded-lg border bg-muted/20 p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-1">
                <FieldLabel htmlFor="export-include-quality" className="text-sm font-medium">
                  Incluir analisis de calidad
                </FieldLabel>
              </div>
              <Switch
                id="export-include-quality"
                checked={includeQuality}
                onCheckedChange={(checked) => setIncludeQuality(checked === true)}
                disabled={isExporting}
                className="mt-0.5 shrink-0"
              />
            </div>
          </Field>
        </div>

        <DialogFooter className="gap-2 border-t px-6 py-4 sm:justify-end">
          <Button type="button" variant="ghost" disabled={isExporting} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={isExporting}
            onClick={() => {
              void onExport(format, { includeQuality });
            }}
          >
            {exportingFormat === format ? <Spinner data-icon="inline-start" /> : null}
            Exportar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

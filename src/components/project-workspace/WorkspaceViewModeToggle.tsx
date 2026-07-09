'use client';

import type { LucideIcon } from 'lucide-react';

import { ToggleGroup, ToggleGroupItem } from '#/components/ui/toggle-group';

export type WorkspaceViewModeOption<TMode extends string> = {
  value: TMode;
  label: string;
  icon: LucideIcon;
};

export function WorkspaceViewModeToggle<TMode extends string>({
  value,
  options,
  onValueChange,
}: {
  value: TMode;
  options: readonly WorkspaceViewModeOption<TMode>[];
  onValueChange: (value: TMode) => void;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={value}
      onValueChange={(nextValue) => {
        if (nextValue) {
          onValueChange(nextValue as TMode);
        }
      }}
      aria-label="Vista"
    >
      {options.map((option) => {
        const Icon = option.icon;

        return (
          <ToggleGroupItem key={option.value} value={option.value} aria-label={option.label}>
            <Icon className="size-4" />
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}

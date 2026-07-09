'use client';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '#/components/ui/collapsible';
import { cn } from '#/lib/utils';
import { CheckCircle2Icon, ChevronDownIcon, LoaderCircleIcon, SearchIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

export type TaskItemFileProps = ComponentProps<'div'>;

export const TaskItemFile = ({ children, className, ...props }: TaskItemFileProps) => (
  <div
    className={cn(
      'inline-flex items-center gap-1 rounded-md border bg-secondary px-1.5 py-0.5 text-xs text-foreground',
      className,
    )}
    {...props}
  >
    {children}
  </div>
);

export type TaskItemProps = ComponentProps<'div'> & {
  status?: 'pending' | 'in_progress' | 'completed';
};

export const TaskItem = ({ children, className, status = 'pending', ...props }: TaskItemProps) => {
  const Icon = status === 'completed' ? CheckCircle2Icon : status === 'in_progress' ? LoaderCircleIcon : SearchIcon;

  return (
    <div className={cn('flex items-start gap-2 text-sm text-muted-foreground', className)} {...props}>
      <Icon className={cn('mt-0.5 size-3.5 shrink-0', status === 'in_progress' ? 'animate-spin text-primary' : null)} />
      <span className="min-w-0">{children}</span>
    </div>
  );
};

export type TaskProps = ComponentProps<typeof Collapsible>;

export const Task = ({ defaultOpen = true, className, ...props }: TaskProps) => (
  <Collapsible className={cn(className)} defaultOpen={defaultOpen} {...props} />
);

export type TaskTriggerProps = ComponentProps<typeof CollapsibleTrigger> & {
  title: string;
};

export const TaskTrigger = ({ children, className, title, ...props }: TaskTriggerProps) => (
  <CollapsibleTrigger asChild className={cn('group', className)} {...props}>
    {children ?? (
      <button
        className="flex w-full cursor-pointer items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        type="button"
      >
        <SearchIcon className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">{title}</span>
        <ChevronDownIcon className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" />
      </button>
    )}
  </CollapsibleTrigger>
);

export type TaskContentProps = ComponentProps<typeof CollapsibleContent>;

export const TaskContent = ({ children, className, ...props }: TaskContentProps) => (
  <CollapsibleContent
    className={cn(
      'text-popover-foreground outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-top-2 data-[state=open]:animate-in data-[state=open]:slide-in-from-top-2',
      className,
    )}
    {...props}
  >
    <div className="mt-3 space-y-2 border-l-2 border-muted pl-4">{children}</div>
  </CollapsibleContent>
);

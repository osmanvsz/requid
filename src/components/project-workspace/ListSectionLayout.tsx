import type { ReactNode } from 'react';
import { CircleDotIcon } from 'lucide-react';

import { cn } from '#/lib/utils';
import { Separator } from '#/components/ui/separator';
import { ScrollArea } from '#/components/ui/scroll-area';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '#/components/ui/empty';

export function ListSectionLayout({
  title,
  description,
  emptyTitle,
  emptyDescription,
  listClassName,
  children,
}: {
  title: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  listClassName?: string;
  children: ReactNode;
}) {
  const count = Array.isArray(children) ? children.length : 1;

  return (
    <ScrollArea className="h-full">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-10 py-16">
        <div className="flex items-start justify-between gap-6">
          <div className="flex-1">
            <h1 className="text-4xl font-semibold tracking-tight">{title}</h1>
            <p className="mt-3 max-w-4xl text-lg leading-8 text-muted-foreground">{description}</p>
          </div>
        </div>

        <Separator />

        {count > 0 ? (
          <div className={cn('grid gap-4', listClassName)}>{children}</div>
        ) : (
          <Empty className="border-border/60">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CircleDotIcon />
              </EmptyMedia>
              <EmptyTitle>{emptyTitle}</EmptyTitle>
              <EmptyDescription>{emptyDescription}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </div>
    </ScrollArea>
  );
}

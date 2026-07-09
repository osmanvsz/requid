'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { cn } from '#/lib/utils';
import { Input } from '#/components/ui/input';
import { Textarea } from '#/components/ui/textarea';

type InlineEditableTextProps = {
  value: string;
  placeholder?: string;
  onCommit: (value: string) => void;
  displayClassName?: string;
  inputClassName?: string;
  multiline?: boolean;
};

export function InlineEditableText({
  value,
  placeholder,
  onCommit,
  displayClassName,
  inputClassName,
  multiline = false,
}: InlineEditableTextProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const syncTextareaHeight = useCallback((element?: HTMLTextAreaElement | null) => {
    const textarea = element ?? textareaRef.current;
    if (!textarea) return;

    textarea.style.height = '0px';
    textarea.style.height = `${textarea.scrollHeight}px`;
  }, []);

  useEffect(() => {
    if (!isEditing) {
      setDraft(value);
    }
  }, [isEditing, value]);

  useEffect(() => {
    if (multiline) {
      syncTextareaHeight();
    }
  }, [multiline, draft, syncTextareaHeight]);

  const commit = () => {
    const nextValue = draft.trim();
    if (nextValue && nextValue !== value) {
      onCommit(nextValue);
    }

    if (!nextValue) {
      setDraft(value);
    }

    setIsEditing(false);
  };

  const cancel = () => {
    setDraft(value);
    setIsEditing(false);
  };

  if (multiline) {
    return (
      <Textarea
        ref={textareaRef}
        autoFocus
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          syncTextareaHeight(event.currentTarget);
        }}
        onBlur={commit}
        onFocus={() => setIsEditing(true)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
            event.preventDefault();
            commit();
          }
          if (event.key === 'Escape') {
            event.preventDefault();
            cancel();
          }
        }}
        placeholder={placeholder}
        spellCheck={false}
        className={cn(
          'w-full! min-h-0! resize-none! overflow-hidden! border-none! shadow-none! outline-none! focus-visible:ring-0!',
          isEditing ? '' : 'bg-transparent! hover:bg-muted/40!',
          displayClassName,
        )}
      />
    );
  }

  return (
    <Input
      autoFocus
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onFocus={() => setIsEditing(true)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          commit();
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          cancel();
        }
      }}
      placeholder={placeholder}
      spellCheck={false}
      className={cn(
        isEditing
          ? 'p-0! h-auto! border-none! shadow-none! focus-visible:ring-0!'
          : 'p-0! h-auto! bg-transparent! border-none! shadow-none! outline-none! focus-visible:ring-0! hover:bg-muted/40!',
        displayClassName,
      )}
    />
  );
}

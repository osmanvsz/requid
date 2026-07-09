import { useEffect } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { Markdown } from 'tiptap-markdown';

import { cn } from '#/lib/utils';

import type { Editor } from '@tiptap/core';

function getMarkdownFromEditor(editor: Editor): string {
  const storage = editor.storage as {
    markdown?: { getMarkdown: () => string };
  };
  return storage.markdown?.getMarkdown() ?? '';
}

export type TiptapEditorProps = {
  content: string;
  onCommit: (markdown: string) => void;
  placeholder?: string;
  className?: string;
};

export function TiptapEditor({
  content,
  onCommit,
  placeholder = 'Describe el concepto…',
  className,
}: TiptapEditorProps) {
  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: [
        StarterKit.configure({
          heading: false,
          blockquote: false,
          horizontalRule: false,
          strike: false,
        }),
        Placeholder.configure({
          placeholder,
        }),
        Markdown.configure({
          html: false,
          transformPastedText: true,
        }),
      ],
      content,
      editorProps: {
        attributes: {
          spellcheck: 'false',
          autocorrect: 'off',
          autocapitalize: 'off',
          class: cn(
            'prose prose-sm dark:prose-invert max-w-none min-h-[4.5rem] px-0 py-1 outline-none',
            'prose-p:my-2 prose-ul:my-2 prose-li:my-0.5',
            'prose-strong:text-foreground',
          ),
        },
      },
      onBlur: ({ editor: ed }) => {
        const next = getMarkdownFromEditor(ed);
        if (next !== content) {
          onCommit(next);
        }
      },
    },
    [],
  );

  useEffect(() => {
    if (!editor || editor.isDestroyed) {
      return;
    }

    const current = getMarkdownFromEditor(editor);
    if (content !== current) {
      editor.commands.setContent(content, { emitUpdate: false });
    }
  }, [editor, content]);

  return (
    <div className={cn('relative', className)}>
      <EditorContent editor={editor} />
    </div>
  );
}

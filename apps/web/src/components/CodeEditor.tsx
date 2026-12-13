'use client';
import { useTheme } from './ThemeToggle';
import Editor, { loader, type OnMount } from '@monaco-editor/react';
import { useRef } from 'react';

// Monaco is served locally (no CDN dependency): /public/monaco/vs
loader.config({ paths: { vs: '/monaco/vs' } });

const MONACO_LANG: Record<string, string> = { python: 'python', c: 'c', cpp: 'cpp', java: 'java', javascript: 'javascript', sql: 'sql' };

/**
 * Monaco editor. The editor owns its text while the student types (uncontrolled) so no keystrokes are lost;
 * external changes (Reset code / language switch) remount the editor via a new React key.
 * Paste / drop / copy are blocked at editor level in addition to the page-level browser-event guards.
 */
export default function CodeEditor({ language, value, onChange, readOnly, blockPaste, onBlockedPaste, heightClass }: { language: string; value: string; onChange: (v: string) => void; readOnly?: boolean; blockPaste?: boolean; onBlockedPaste?: () => void; heightClass?: string }) {
  const theme = useTheme();
  const editorRef = useRef<any>(null);
  const emitted = useRef(value);
  const cb = useRef({ onChange, onBlockedPaste });
  cb.current = { onChange, onBlockedPaste };

  const onMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    editor.onDidChangeModelContent(() => {
      const v = editor.getValue();
      emitted.current = v;
      cb.current.onChange(v);
    });
    if (!blockPaste) return;
    const block = () => cb.current.onBlockedPaste?.();
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyV, block);
    editor.addCommand(monaco.KeyMod.Shift | monaco.KeyCode.Insert, block);
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyC, block);
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyX, block);
    // Any paste that still gets through (browser menu, OS shortcut) is undone
    editor.onDidPaste(() => {
      editor.trigger('guard', 'undo', null);
      block();
    });
  };
  return (
    <div className={heightClass ?? 'h-[360px] min-h-[280px]'} data-testid="code-editor">
      <Editor
        height="100%"
        language={MONACO_LANG[language] ?? 'plaintext'}
        defaultValue={value}
        theme={theme === 'dark' ? 'vs-dark' : 'vs'}
        onMount={onMount}
        options={{ readOnly, minimap: { enabled: false }, fontSize: 13, scrollBeyondLastLine: false, automaticLayout: true, contextmenu: !blockPaste, dragAndDrop: !blockPaste, wordWrap: 'on', tabSize: 4, autoClosingBrackets: 'never', autoClosingQuotes: 'never' }}
      />
    </div>
  );
}

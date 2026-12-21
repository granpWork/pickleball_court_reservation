import React, { useRef, useState } from 'react';
import { Bold, Italic, Heading2, List, ListOrdered, Eye, Edit3 } from 'lucide-react';
import { FormattedText } from '../../../utils/formattedTextUtils';

interface FormattedTextEditorProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
}

export const FormattedTextEditor: React.FC<FormattedTextEditorProps> = ({
  id,
  value,
  onChange,
  placeholder,
  rows = 4,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  const applyWrap = (prefix: string, suffix: string, fallback: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${prefix}${fallback}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallback;
    const next = value.slice(0, start) + prefix + selected + suffix + value.slice(end);
    onChange(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 0);
  };

  const applyLinePrefix = (linePrefix: string, fallback: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value ? `${value}\n` : ''}${linePrefix}${fallback}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallback;

    let startNumber = 1;
    if (linePrefix === '1. ') {
      const beforeLines = value.slice(0, start).split('\n');
      for (let idx = beforeLines.length - 1; idx >= 0; idx--) {
        const line = beforeLines[idx].trim();
        if (!line) continue;
        const m = line.match(/^(\d+)[.)]\s+/);
        if (m) {
          startNumber = parseInt(m[1], 10) + 1;
        }
        break;
      }
    }

    const prefixed = selected
      .split('\n')
      .map((line, idx) =>
        linePrefix === '1. ' ? `${startNumber + idx}. ${line}` : `${linePrefix}${line}`
      )
      .join('\n');
    const needsLeadingNewline = start > 0 && value[start - 1] !== '\n' ? '\n' : '';
    const next = value.slice(0, start) + needsLeadingNewline + prefixed + value.slice(end);
    onChange(next);
    setTimeout(() => {
      el.focus();
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;

    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = value.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
    const block = value.slice(lineStart, lineEnd);
    const blockLines = block.split('\n');

    if (e.shiftKey) {
      let removedBeforeStart = 0;
      let totalRemoved = 0;
      const outdented = blockLines.map((line, idx) => {
        const removeMatch = line.match(/^( {1,2}|\t)/);
        const removeLen = removeMatch ? removeMatch[0].length : 0;
        if (idx === 0) removedBeforeStart = Math.min(removeLen, start - lineStart);
        totalRemoved += removeLen;
        return line.slice(removeLen);
      });
      const next = value.slice(0, lineStart) + outdented.join('\n') + value.slice(lineEnd);
      onChange(next);
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(
          Math.max(lineStart, start - removedBeforeStart),
          Math.max(lineStart, end - totalRemoved)
        );
      }, 0);
    } else if (start === end && blockLines.length === 1 && start > lineStart) {
      const next = value.slice(0, start) + '  ' + value.slice(end);
      onChange(next);
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + 2, start + 2);
      }, 0);
    } else {
      const indented = blockLines.map((line) => `  ${line}`);
      const next = value.slice(0, lineStart) + indented.join('\n') + value.slice(lineEnd);
      onChange(next);
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + 2, end + blockLines.length * 2);
      }, 0);
    }
  };

  return (
    <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden focus-within:border-brand-lime transition-colors">
      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-900/80 border-b border-slate-800">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={previewMode}
            onClick={() => applyWrap('**', '**', 'bold text')}
            title="Bold (**text**)"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={previewMode}
            onClick={() => applyWrap('*', '*', 'italic text')}
            title="Italic (*text*)"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={previewMode}
            onClick={() => applyLinePrefix('## ', 'Section Heading')}
            title="Heading (## Heading)"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <Heading2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={previewMode}
            onClick={() => applyLinePrefix('- ', 'List item')}
            title="Bullet List (- item)"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={previewMode}
            onClick={() => applyLinePrefix('1. ', 'List item')}
            title="Numbered List (1. item)"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setPreviewMode((prev) => !prev)}
          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
        >
          {previewMode ? (
            <>
              <Edit3 className="w-3 h-3 text-brand-lime" />
              <span>Edit</span>
            </>
          ) : (
            <>
              <Eye className="w-3 h-3 text-brand-lime" />
              <span>Preview</span>
            </>
          )}
        </button>
      </div>

      {previewMode ? (
        <div className="p-4 min-h-[108px]">
          {value.trim() ? (
            <FormattedText content={value} />
          ) : (
            <p className="text-xs text-slate-500 italic">Nothing to preview yet.</p>
          )}
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          id={id}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full px-4 py-3 bg-transparent text-sm text-white focus:outline-none resize-y"
        />
      )}
    </div>
  );
};

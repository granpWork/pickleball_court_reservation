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
    const prefixed = selected
      .split('\n')
      .map((line, idx) =>
        linePrefix === '1. ' ? `${idx + 1}. ${line}` : `${linePrefix}${line}`
      )
      .join('\n');
    const needsLeadingNewline = start > 0 && value[start - 1] !== '\n' ? '\n' : '';
    const next = value.slice(0, start) + needsLeadingNewline + prefixed + value.slice(end);
    onChange(next);
    setTimeout(() => {
      el.focus();
    }, 0);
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
          placeholder={placeholder}
          className="w-full px-4 py-3 bg-transparent text-sm text-white focus:outline-none resize-y"
        />
      )}
    </div>
  );
};

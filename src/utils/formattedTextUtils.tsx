import React from 'react';

interface FormattedTextProps {
  content?: string | null;
  className?: string;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-bold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={idx} className="italic text-slate-200">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

function renderParagraphLines(lines: string[], keyPrefix: string): React.ReactNode {
  return lines.map((line, idx) => (
    <React.Fragment key={`${keyPrefix}-l-${idx}`}>
      {idx > 0 && <br />}
      {renderInlineFormatting(line)}
    </React.Fragment>
  ));
}

export const FormattedText: React.FC<FormattedTextProps> = ({ content, className = '' }) => {
  if (!content || !content.trim()) return null;

  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      const sizeClass =
        level === 1
          ? 'text-sm sm:text-base font-extrabold text-white mt-2'
          : level === 2
          ? 'text-xs sm:text-sm font-bold text-brand-lime mt-1.5'
          : 'text-xs font-bold text-slate-100 mt-1';
      blocks.push(
        <h4 key={`h-${i}`} className={sizeClass}>
          {renderInlineFormatting(headingText)}
        </h4>
      );
      i++;
      continue;
    }

    // Unordered bullet list (-, *, •)
    if (/^([-*•])\s+/.test(trimmed)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length && /^([-*•])\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^([-*•])\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${startIdx}`} className="list-disc pl-5 space-y-1 text-slate-300">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered numbered list (1., 2., ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${startIdx}`} className="list-decimal pl-5 space-y-1 text-slate-300">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph (until blank line or next heading/list)
    const paraLines: string[] = [];
    const startIdx = i;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3})\s+/.test(lines[i].trim()) &&
      !/^([-*•])\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={`p-${startIdx}`} className="text-slate-300 leading-relaxed">
        {renderParagraphLines(paraLines, `p-${startIdx}`)}
      </p>
    );
  }

  return <div className={`space-y-2.5 text-xs sm:text-sm ${className}`}>{blocks}</div>;
};

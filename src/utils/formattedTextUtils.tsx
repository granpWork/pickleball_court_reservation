import React from 'react';

interface FormattedTextProps {
  content?: string | null;
  className?: string;
}

interface ParsedListItem {
  kind: 'ul' | 'ol';
  number?: number;
  text: string;
  indent: number;
}

interface ListNode extends ParsedListItem {
  children: ListNode[];
}

function normalizeIndent(rawLine: string): { expanded: string; indent: number } {
  const expanded = rawLine.replace(/\t/g, '  ');
  const match = expanded.match(/^(\s*)/);
  return { expanded, indent: match ? match[1].length : 0 };
}

function parseListLine(rawLine: string): ParsedListItem | null {
  const { expanded, indent } = normalizeIndent(rawLine);
  const trimmed = expanded.trim();
  if (!trimmed) return null;

  const ulMatch = trimmed.match(/^([-*•◦▪‣])\s+(.+)$/);
  if (ulMatch) {
    return { kind: 'ul', text: ulMatch[2], indent };
  }

  const olMatch = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
  if (olMatch) {
    return {
      kind: 'ol',
      number: parseInt(olMatch[1], 10),
      text: olMatch[2],
      indent,
    };
  }

  return null;
}

function buildListTree(items: ParsedListItem[]): ListNode[] {
  const roots: ListNode[] = [];
  const stack: ListNode[] = [];

  for (const item of items) {
    const node: ListNode = { ...item, children: [] };
    while (stack.length > 0 && item.indent <= stack[stack.length - 1].indent) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }

  return roots;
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

function renderListNodes(nodes: ListNode[], keyPrefix: string, depth = 0): React.ReactNode[] {
  const elements: React.ReactNode[] = [];
  let idx = 0;

  while (idx < nodes.length) {
    const groupKind = nodes[idx].kind;
    const group: ListNode[] = [];
    const startIdx = idx;

    while (idx < nodes.length && nodes[idx].kind === groupKind) {
      group.push(nodes[idx]);
      idx++;
    }

    if (groupKind === 'ol') {
      const startNum = group[0]?.number ?? 1;
      elements.push(
        <ol
          key={`${keyPrefix}-ol-${startIdx}`}
          start={startNum}
          className={`list-decimal pl-5 space-y-1 text-slate-300 ${depth > 0 ? 'mt-1' : ''}`}
        >
          {group.map((node, itemIdx) => (
            <li key={`${keyPrefix}-oli-${startIdx}-${itemIdx}`} value={node.number}>
              {renderInlineFormatting(node.text)}
              {node.children.length > 0 &&
                renderListNodes(node.children, `${keyPrefix}-c-${startIdx}-${itemIdx}`, depth + 1)}
            </li>
          ))}
        </ol>
      );
    } else {
      const bulletClass =
        depth === 0 ? 'list-disc' : depth === 1 ? 'list-[circle]' : 'list-[square]';
      elements.push(
        <ul
          key={`${keyPrefix}-ul-${startIdx}`}
          className={`${bulletClass} pl-5 space-y-1 text-slate-300 ${depth > 0 ? 'mt-1' : ''}`}
        >
          {group.map((node, itemIdx) => (
            <li key={`${keyPrefix}-uli-${startIdx}-${itemIdx}`}>
              {renderInlineFormatting(node.text)}
              {node.children.length > 0 &&
                renderListNodes(node.children, `${keyPrefix}-c-${startIdx}-${itemIdx}`, depth + 1)}
            </li>
          ))}
        </ul>
      );
    }
  }

  return elements;
}

function renderParagraphLines(lines: string[], keyPrefix: string): React.ReactNode {
  return lines.map((line, idx) => {
    const { expanded, indent } = normalizeIndent(line);
    const trimmed = expanded.trimStart();
    if (indent > 0) {
      return (
        <span
          key={`${keyPrefix}-l-${idx}`}
          className="block"
          style={{ paddingLeft: `${Math.min(indent, 16) * 0.45}rem` }}
        >
          {renderInlineFormatting(trimmed)}
        </span>
      );
    }
    return (
      <React.Fragment key={`${keyPrefix}-l-${idx}`}>
        {idx > 0 && <br />}
        {renderInlineFormatting(line)}
      </React.Fragment>
    );
  });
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

    // List block (ordered or unordered, supporting nested indentation and blank lines between items)
    const firstListItem = parseListLine(rawLine);
    if (firstListItem) {
      const listItems: ParsedListItem[] = [];
      const startIdx = i;

      while (i < lines.length) {
        const parsed = parseListLine(lines[i]);
        if (parsed) {
          listItems.push(parsed);
          i++;
          continue;
        }
        // Allow blank lines inside a list if the next non-blank line is also a list item
        if (lines[i].trim() === '') {
          let lookahead = i + 1;
          while (lookahead < lines.length && lines[lookahead].trim() === '') {
            lookahead++;
          }
          if (lookahead < lines.length && parseListLine(lines[lookahead])) {
            i = lookahead;
            continue;
          }
        }
        break;
      }

      const tree = buildListTree(listItems);
      blocks.push(...renderListNodes(tree, `list-${startIdx}`, 0));
      continue;
    }

    // Regular paragraph (until blank line or next heading/list)
    const paraLines: string[] = [];
    const startIdx = i;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3})\s+/.test(lines[i].trim()) &&
      !parseListLine(lines[i])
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

export type CSyntaxKind =
  | 'plain'
  | 'directive'
  | 'comment'
  | 'string'
  | 'number'
  | 'type'
  | 'keyword'
  | 'builtin'
  | 'punct';

export interface CSyntaxToken {
  text: string;
  kind: CSyntaxKind;
}

const C_TYPES = new Set([
  'int',
  'float',
  'double',
  'char',
  'void',
  'long',
  'short',
  'signed',
  'unsigned',
  'const',
  'struct',
  'enum',
  'typedef',
  'bool',
]);

const C_KEYWORDS = new Set([
  'if',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'default',
  'break',
  'continue',
  'return',
  'goto',
  'sizeof',
]);

const C_BUILTINS = new Set([
  'printf',
  'scanf',
  'puts',
  'gets',
  'getchar',
  'putchar',
  'sqrt',
  'pow',
  'abs',
  'fabs',
  'ceil',
  'floor',
  'strlen',
  'strcpy',
  'strcmp',
  'toupper',
  'tolower',
  'rand',
  'srand',
  'main',
]);

/**
 * Tokenize a single line of C code for eye-safe syntax highlighting.
 * Renders safely via React text nodes (no raw HTML injection).
 */
export function highlightCLine(line: string): CSyntaxToken[] {
  if (!line) return [];

  const trimmed = line.trimStart();
  if (trimmed.startsWith('#')) {
    const leadingLen = line.length - trimmed.length;
    const out: CSyntaxToken[] = [];
    if (leadingLen > 0) out.push({ text: line.slice(0, leadingLen), kind: 'plain' });
    // Highlight header path inside <...> or "..." if present
    const incMatch = trimmed.match(/^(#\s*\w+)(\s*)(<[^>]*>|"[^"]*")?(.*)$/);
    if (incMatch) {
      out.push({ text: incMatch[1], kind: 'directive' });
      if (incMatch[2]) out.push({ text: incMatch[2], kind: 'plain' });
      if (incMatch[3]) out.push({ text: incMatch[3], kind: 'string' });
      if (incMatch[4]) out.push({ text: incMatch[4], kind: 'comment' });
      return out;
    }
    out.push({ text: trimmed, kind: 'directive' });
    return out;
  }

  const tokens: CSyntaxToken[] = [];
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    // Single-line comment
    if (ch === '/' && line[i + 1] === '/') {
      tokens.push({ text: line.slice(i), kind: 'comment' });
      break;
    }

    // Inline block comment
    if (ch === '/' && line[i + 1] === '*') {
      const end = line.indexOf('*/', i + 2);
      if (end === -1) {
        tokens.push({ text: line.slice(i), kind: 'comment' });
        break;
      }
      tokens.push({ text: line.slice(i, end + 2), kind: 'comment' });
      i = end + 2;
      continue;
    }

    // String / char literal
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ text: line.slice(i, j), kind: 'string' });
      i = j;
      continue;
    }

    // Number literal
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[0-9.uUlLfF]/.test(line[j])) j++;
      tokens.push({ text: line.slice(i, j), kind: 'number' });
      i = j;
      continue;
    }

    // Identifier / keyword / datatype / builtin function
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[A-Za-z0-9_]/.test(line[j])) j++;
      const word = line.slice(i, j);
      if (C_TYPES.has(word)) {
        tokens.push({ text: word, kind: 'type' });
      } else if (C_KEYWORDS.has(word)) {
        tokens.push({ text: word, kind: 'keyword' });
      } else if (C_BUILTINS.has(word)) {
        tokens.push({ text: word, kind: 'builtin' });
      } else {
        // Peek ahead for custom function call name(
        let k = j;
        while (k < line.length && line[k] === ' ') k++;
        if (line[k] === '(') {
          tokens.push({ text: word, kind: 'builtin' });
        } else {
          tokens.push({ text: word, kind: 'plain' });
        }
      }
      i = j;
      continue;
    }

    // Multi-character operators (==, !=, <=, >=, &&, ||, ++, --, +=, -=, *=, /=)
    const twoChar = line.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '%='].includes(twoChar)) {
      tokens.push({ text: twoChar, kind: 'punct' });
      i += 2;
      continue;
    }

    // Operators and braces
    if ('{}()[];,+-*/%=<>!&|^~?:'.includes(ch)) {
      tokens.push({ text: ch, kind: 'punct' });
      i++;
      continue;
    }

    // Whitespace or other character
    let j = i + 1;
    while (j < line.length && line[j] === ' ' && ch === ' ') j++;
    tokens.push({ text: line.slice(i, j), kind: 'plain' });
    i = j;
  }

  return tokens;
}

/**
 * Color class mapping using semantic CSS variables tuned for both Light & Dark themes.
 */
export const C_SYNTAX_STYLE: Record<CSyntaxKind, string> = {
  plain: 'text-[var(--ll-text)]',
  directive: 'text-[var(--ll-syn-directive)] font-medium',
  comment: 'text-[var(--ll-syn-comment)] italic',
  string: 'text-[var(--ll-syn-string)]',
  number: 'text-[var(--ll-syn-number)]',
  type: 'text-[var(--ll-syn-type)] font-semibold',
  keyword: 'text-[var(--ll-syn-keyword)] font-semibold',
  builtin: 'text-[var(--ll-syn-builtin)] font-medium',
  punct: 'text-[var(--ll-syn-punct)]',
};

/**
 * Lightweight C code formatter: fixes brace indentation (4 spaces per level)
 * and indents single-statement bodies under if / else if / else / for / while.
 */
export function formatCCode(source: string): string {
  const lines = source.replace(/\t/g, '    ').split('\n');
  const out: string[] = [];
  let depth = 0;
  let pendingSingleIndent = false;

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }

    if (trimmed.startsWith('#')) {
      out.push(trimmed);
      continue;
    }

    const startsWithClose = trimmed.startsWith('}');
    if (startsWithClose) {
      depth = Math.max(0, depth - 1);
      pendingSingleIndent = false;
    }

    const isCaseLabel = /^(case\b.*:|default\s*:)/.test(trimmed);
    const effectiveDepth = Math.max(
      0,
      depth + (pendingSingleIndent && !trimmed.startsWith('{') ? 1 : 0) - (isCaseLabel ? 1 : 0)
    );

    out.push(`${'    '.repeat(effectiveDepth)}${trimmed}`);

    // Count net brace change ignoring strings and comments
    let opens = 0;
    let closes = 0;
    let inStr: string | null = null;
    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (!inStr && ch === '/' && trimmed[i + 1] === '/') break;
      if (inStr) {
        if (ch === '\\') { i++; continue; }
        if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '"' || ch === "'") { inStr = ch; continue; }
      if (ch === '{') opens++;
      if (ch === '}') closes++;
    }

    if (startsWithClose) {
      // We already decremented 1 for the leading '}'
      depth = Math.max(0, depth + opens - Math.max(0, closes - 1));
    } else {
      depth = Math.max(0, depth + opens - closes);
    }

    // Track single-line unbraced if / else if / else / for / while
    const isUnbracedControl =
      /^(if\s*\(.*\)|else\s+if\s*\(.*\)|else|for\s*\(.*\)|while\s*\(.*\))$/.test(trimmed) &&
      !trimmed.endsWith('{') &&
      !trimmed.endsWith(';');
    pendingSingleIndent = isUnbracedControl;
  }

  return out.join('\n');
}

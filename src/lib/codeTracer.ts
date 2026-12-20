import type { ExecutionFrame } from '../types';

type PyVal = number | string | boolean | null | PyVal[];
type Env = Map<string, PyVal>;

function formatVal(v: PyVal): string {
  if (v === null) return 'None';
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (Array.isArray(v)) return `[${v.map(formatVal).join(', ')}]`;
  if (typeof v === 'string') return v;
  if (Number.isNaN(v)) return 'NaN';
  if (!Number.isFinite(v)) return v > 0 ? 'Infinity' : '-Infinity';
  return String(v);
}

function getTypeName(v: PyVal): string {
  if (v === null) return 'NoneType';
  if (typeof v === 'boolean') return 'bool';
  if (Array.isArray(v)) return 'list';
  if (typeof v === 'string') return 'str';
  return Number.isInteger(v) ? 'int' : 'float';
}

function isTruthy(v: PyVal): boolean {
  if (v === null || v === false) return false;
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  if (typeof v === 'string') return v.length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

// Tokenizer for safe recursive-descent Python expression evaluator (no eval/Function)
interface Token {
  type: 'num' | 'str' | 'id' | 'op' | 'punct';
  val: string;
}

const TWO_CHAR_OPS = new Set(['==', '!=', '<=', '>=', '//', '**', '<<', '>>']);
const KEYWORDS = new Set(['and', 'or', 'not', 'if', 'else', 'True', 'False', 'None']);

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === ' ' || ch === '\t') {
      i++;
      continue;
    }
    if (ch === '#') break;
    if (ch === '"' || ch === "'") {
      const q = ch;
      let s = '';
      i++;
      while (i < expr.length && expr[i] !== q) {
        if (expr[i] === '\\' && i + 1 < expr.length) {
          const nxt = expr[i + 1];
          s += nxt === 'n' ? '\n' : nxt === 't' ? '\t' : nxt;
          i += 2;
        } else {
          s += expr[i++];
        }
      }
      i++; // closing quote
      tokens.push({ type: 'str', val: s });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(expr[i + 1] || ''))) {
      let s = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) s += expr[i++];
      tokens.push({ type: 'num', val: s });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let s = '';
      while (i < expr.length && /[A-Za-z0-9_]/.test(expr[i])) s += expr[i++];
      if (KEYWORDS.has(s)) tokens.push({ type: 'op', val: s });
      else tokens.push({ type: 'id', val: s });
      continue;
    }
    const pair = expr.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(pair)) {
      tokens.push({ type: 'op', val: pair });
      i += 2;
      continue;
    }
    if ('+-*/%<>&|^~'.includes(ch)) {
      tokens.push({ type: 'op', val: ch });
      i++;
      continue;
    }
    if ('()[],:'.includes(ch)) {
      tokens.push({ type: 'punct', val: ch });
      i++;
      continue;
    }
    throw new Error(`Unsupported character "${ch}" in expression`);
  }
  return tokens;
}

class ExprParser {
  private pos = 0;
  private skipDepth = 0;
  constructor(private tokens: Token[], private env: Env, private outputs: string[]) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }
  private consume(): Token {
    return this.tokens[this.pos++];
  }
  private match(val: string): boolean {
    if (this.peek()?.val === val) {
      this.pos++;
      return true;
    }
    return false;
  }

  parse(): PyVal {
    const val = this.parseTernary();
    return val;
  }

  private parseTernary(): PyVal {
    const thenVal = this.parseOr();
    if (this.peek()?.type === 'op' && this.peek()?.val === 'if') {
      this.consume(); // if
      const cond = this.parseOr();
      if (!this.match('else')) throw new Error('Expected "else" in conditional expression');
      const elseVal = this.parseTernary();
      return isTruthy(cond) ? thenVal : elseVal;
    }
    return thenVal;
  }

  private parseOr(): PyVal {
    let left = this.parseAnd();
    while (this.peek()?.type === 'op' && this.peek()?.val === 'or') {
      this.consume();
      const shortCircuit = isTruthy(left);
      if (shortCircuit) this.skipDepth++;
      const right = this.parseAnd();
      if (shortCircuit) this.skipDepth--;
      left = shortCircuit ? left : right;
    }
    return left;
  }

  private parseAnd(): PyVal {
    let left = this.parseNot();
    while (this.peek()?.type === 'op' && this.peek()?.val === 'and') {
      this.consume();
      const shortCircuit = !isTruthy(left);
      if (shortCircuit) this.skipDepth++;
      const right = this.parseNot();
      if (shortCircuit) this.skipDepth--;
      left = shortCircuit ? left : right;
    }
    return left;
  }

  private parseNot(): PyVal {
    if (this.peek()?.type === 'op' && this.peek()?.val === 'not') {
      this.consume();
      return !isTruthy(this.parseNot());
    }
    return this.parseCmp();
  }

  private parseCmp(): PyVal {
    let left = this.parseBitOr();
    const cmpOps = new Set(['==', '!=', '<', '<=', '>', '>=']);
    while (this.peek()?.type === 'op' && cmpOps.has(this.peek()!.val)) {
      const op = this.consume().val;
      const right = this.parseBitOr();
      if (op === '==') left = left === right;
      else if (op === '!=') left = left !== right;
      else if (op === '<') left = Number(left) < Number(right);
      else if (op === '<=') left = Number(left) <= Number(right);
      else if (op === '>') left = Number(left) > Number(right);
      else if (op === '>=') left = Number(left) >= Number(right);
    }
    return left;
  }

  private parseBitOr(): PyVal {
    let left = this.parseBitXor();
    while (this.match('|')) left = (Number(left) | Number(this.parseBitXor()));
    return left;
  }

  private parseBitXor(): PyVal {
    let left = this.parseBitAnd();
    while (this.match('^')) left = (Number(left) ^ Number(this.parseBitAnd()));
    return left;
  }

  private parseBitAnd(): PyVal {
    let left = this.parseShift();
    while (this.match('&')) left = (Number(left) & Number(this.parseShift()));
    return left;
  }

  private parseShift(): PyVal {
    let left = this.parseAdd();
    while (this.peek()?.type === 'op' && (this.peek()!.val === '<<' || this.peek()!.val === '>>')) {
      const op = this.consume().val;
      const right = Number(this.parseAdd());
      left = op === '<<' ? Number(left) << right : Number(left) >> right;
    }
    return left;
  }

  private parseAdd(): PyVal {
    let left = this.parseMul();
    while (this.peek()?.type === 'op' && (this.peek()!.val === '+' || this.peek()!.val === '-')) {
      const op = this.consume().val;
      const right = this.parseMul();
      if (op === '+') {
        if (typeof left === 'string' || typeof right === 'string') left = String(left) + String(right);
        else left = Number(left) + Number(right);
      } else {
        left = Number(left) - Number(right);
      }
    }
    return left;
  }

  private parseMul(): PyVal {
    let left = this.parseUnary();
    while (this.peek()?.type === 'op' && ['*', '/', '//', '%'].includes(this.peek()!.val)) {
      const op = this.consume().val;
      const right = this.parseUnary();
      if (op === '*') {
        if (typeof left === 'string' && typeof right === 'number') left = left.repeat(Math.max(0, Math.floor(right)));
        else if (typeof right === 'string' && typeof left === 'number') left = right.repeat(Math.max(0, Math.floor(left)));
        else left = Number(left) * Number(right);
      } else if (op === '/') {
        if (this.skipDepth > 0) { left = 0; continue; }
        if (Number(right) === 0) throw new Error('ZeroDivisionError: division by zero');
        left = Number(left) / Number(right);
      } else if (op === '//') {
        if (this.skipDepth > 0) { left = 0; continue; }
        if (Number(right) === 0) throw new Error('ZeroDivisionError: integer division by zero');
        left = Math.floor(Number(left) / Number(right));
      } else if (op === '%') {
        if (this.skipDepth > 0) { left = 0; continue; }
        if (Number(right) === 0) throw new Error('ZeroDivisionError: modulo by zero');
        left = Number(left) % Number(right);
      }
    }
    return left;
  }

  private parseUnary(): PyVal {
    if (this.peek()?.type === 'op' && ['+', '-', '~'].includes(this.peek()!.val)) {
      const op = this.consume().val;
      const val = Number(this.parseUnary());
      if (op === '-') return -val;
      if (op === '~') return ~val;
      return +val;
    }
    return this.parsePow();
  }

  private parsePow(): PyVal {
    const left = this.parsePrimary();
    if (this.match('**')) {
      return Math.pow(Number(left), Number(this.parseUnary()));
    }
    return left;
  }

  private parsePrimary(): PyVal {
    const tok = this.peek();
    if (!tok) throw new Error('Unexpected end of expression');
    if (tok.type === 'num') {
      this.consume();
      return Number(tok.val);
    }
    if (tok.type === 'str') {
      this.consume();
      return tok.val;
    }
    if (tok.type === 'op' && tok.val === 'True') {
      this.consume();
      return true;
    }
    if (tok.type === 'op' && tok.val === 'False') {
      this.consume();
      return false;
    }
    if (tok.type === 'op' && tok.val === 'None') {
      this.consume();
      return null;
    }
    if (this.match('(')) {
      const v = this.parse();
      if (!this.match(')')) throw new Error('Missing closing parenthesis ")"');
      return v;
    }
    if (this.match('[')) {
      const items: PyVal[] = [];
      if (!this.match(']')) {
        do {
          items.push(this.parse());
        } while (this.match(','));
        if (!this.match(']')) throw new Error('Missing closing bracket "]"');
      }
      return items;
    }
    if (tok.type === 'id') {
      this.consume();
      if (this.match('(')) {
        const args: PyVal[] = [];
        if (!this.match(')')) {
          do {
            args.push(this.parse());
          } while (this.match(','));
          if (!this.match(')')) throw new Error('Missing closing parenthesis ")"');
        }
        return this.callBuiltin(tok.val, args);
      }
      if (!this.env.has(tok.val)) {
        throw new Error(`NameError: name '${tok.val}' is not defined`);
      }
      let val: PyVal = this.env.get(tok.val) ?? null;
      while (this.match('[')) {
        const idx = Math.floor(Number(this.parse()));
        if (!this.match(']')) throw new Error('Missing "]"');
        if (Array.isArray(val)) val = val[idx] ?? null;
        else if (typeof val === 'string') val = val[idx] ?? '';
      }
      return val;
    }
    throw new Error(`Unexpected token "${tok.val}"`);
  }

  private callBuiltin(name: string, args: PyVal[]): PyVal {
    switch (name) {
      case 'print': {
        this.outputs.push(args.map(formatVal).join(' '));
        return null;
      }
      case 'abs': return Math.abs(Number(args[0] ?? 0));
      case 'int': return Math.trunc(Number(args[0] ?? 0));
      case 'float': return Number(args[0] ?? 0);
      case 'str': return formatVal(args[0] ?? '');
      case 'len': {
        const v = args[0];
        if (Array.isArray(v) || typeof v === 'string') return v.length;
        return 0;
      }
      case 'min': return Math.min(...args.map(Number));
      case 'max': return Math.max(...args.map(Number));
      case 'round': return Number(args[0] ?? 0);
      case 'pow': return Math.pow(Number(args[0] ?? 0), Number(args[1] ?? 1));
      case 'range': {
        const nums = args.map((a) => Math.floor(Number(a)));
        let start = 0;
        let stop = 0;
        let step = 1;
        if (nums.length === 1) stop = nums[0];
        else if (nums.length === 2) { start = nums[0]; stop = nums[1]; }
        else if (nums.length >= 3) { start = nums[0]; stop = nums[1]; step = nums[2] || 1; }
        const out: number[] = [];
        for (let x = start; step > 0 ? x < stop : x > stop; x += step) {
          if (out.length > 120) break;
          out.push(x);
        }
        return out;
      }
      default:
        throw new Error(`Unsupported function "${name}()"`);
    }
  }
}

function evalExpr(expr: string, env: Env, outputs: string[]): PyVal {
  const parser = new ExprParser(tokenize(expr), env, outputs);
  return parser.parse();
}

interface ParsedLine {
  lineNum: number; // 1-indexed
  indent: number;
  text: string;
}

function snapshotVars(env: Env, changedNames: Set<string>) {
  return Array.from(env.entries()).map(([name, val]) => ({
    name,
    value: formatVal(val),
    type: getTypeName(val),
    changed: changedNames.has(name),
    isList: Array.isArray(val),
    listItems: Array.isArray(val) ? val.map(formatVal) : undefined,
  }));
}

function stripInlineComment(line: string): string {
  let inQ: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '\\') { i++; continue; }
      if (ch === inQ) inQ = null;
    } else {
      if (ch === '"' || ch === "'") inQ = ch;
      else if (ch === '#') return line.slice(0, i);
    }
  }
  return line;
}

export function tracePythonCode(source: string): { frames: ExecutionFrame[]; output: string[]; error?: string } {
  const rawLines = source.split('\n');
  const lines: ParsedLine[] = [];
  rawLines.forEach((raw, idx) => {
    const noComment = stripInlineComment(raw).replace(/\s+$/, '');
    if (noComment.trim().length === 0) return;
    const indent = noComment.search(/\S/);
    lines.push({ lineNum: idx + 1, indent, text: noComment.trim() });
  });

  const env: Env = new Map();
  const outputs: string[] = [];
  const frames: ExecutionFrame[] = [];
  let prevLine: number | null = null;
  const MAX_STEPS = 250;

  function record(
    line: number,
    codeLine: string,
    event: ExecutionFrame['event'],
    explanation: string,
    changed: string[] = [],
    conditionResult?: boolean
  ) {
    if (frames.length >= MAX_STEPS) {
      throw new Error('Execution paused after 250 steps (possible infinite loop).');
    }
    frames.push({
      step: frames.length + 1,
      line,
      prevLine,
      codeLine,
      event,
      explanation,
      variables: snapshotVars(env, new Set(changed)),
      output: [...outputs],
      conditionResult,
      callStack: ['<main>'],
    });
    prevLine = line;
  }

  function findBlockEnd(startIdx: number, parentIndent: number): number {
    let j = startIdx;
    while (j < lines.length && lines[j].indent > parentIndent) j++;
    return j;
  }

  type FlowSignal = 'none' | 'break' | 'continue';

  function execRange(startIdx: number, endIdx: number): FlowSignal {
    let idx = startIdx;
    while (idx < endIdx) {
      const stmt = lines[idx];
      const text = stmt.text;

      if (text === 'break') {
        record(stmt.lineNum, text, 'loop', 'break exits the current loop immediately.');
        return 'break';
      }
      if (text === 'continue') {
        record(stmt.lineNum, text, 'loop', 'continue jumps straight to the next loop iteration.');
        return 'continue';
      }
      if (text === 'pass') {
        record(stmt.lineNum, text, 'line', 'No operation (pass).');
        idx++;
        continue;
      }

      // if / elif / else chain
      if (text.startsWith('if ') && text.endsWith(':')) {
        let taken = false;
        let cur = idx;
        while (cur < endIdx) {
          const curStmt = lines[cur];
          const curText = curStmt.text;
          const isIf = cur === idx && curText.startsWith('if ');
          const isElif = cur > idx && curText.startsWith('elif ');
          const isElse = cur > idx && curText === 'else:';
          if (!isIf && !isElif && !isElse) break;
          if (curStmt.indent !== stmt.indent) break;

          const bodyStart = cur + 1;
          const bodyEnd = findBlockEnd(bodyStart, curStmt.indent);

          if (isElse) {
            if (!taken) {
              record(curStmt.lineNum, curText, 'condition', 'Previous conditions were False — entering else branch.', [], true);
              const sig = execRange(bodyStart, bodyEnd);
              if (sig !== 'none') return sig;
            }
            cur = bodyEnd;
            break;
          } else {
            const condExpr = curText.slice(isIf ? 3 : 5, -1).trim();
            if (!taken) {
              const condVal = isTruthy(evalExpr(condExpr, env, outputs));
              record(
                curStmt.lineNum,
                curText,
                'condition',
                `Checked "${condExpr}" → ${condVal ? 'True (enter branch)' : 'False (skip branch)'}.`,
                [],
                condVal
              );
              if (condVal) {
                taken = true;
                const sig = execRange(bodyStart, bodyEnd);
                if (sig !== 'none') return sig;
              }
            }
            cur = bodyEnd;
          }
        }
        idx = cur;
        continue;
      }

      // while loop
      if (text.startsWith('while ') && text.endsWith(':')) {
        const condExpr = text.slice(6, -1).trim();
        const bodyStart = idx + 1;
        const bodyEnd = findBlockEnd(bodyStart, stmt.indent);
        let guard = 0;
        while (guard++ < 150) {
          const condVal = isTruthy(evalExpr(condExpr, env, outputs));
          record(
            stmt.lineNum,
            text,
            'loop',
            `Loop check "${condExpr}" → ${condVal ? 'True (run body)' : 'False (exit loop)'}.`,
            [],
            condVal
          );
          if (!condVal) break;
          const sig = execRange(bodyStart, bodyEnd);
          if (sig === 'break') break;
        }
        idx = bodyEnd;
        continue;
      }

      // for loop
      const forMatch = text.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(.+):$/);
      if (forMatch) {
        const varName = forMatch[1];
        const iterExpr = forMatch[2].trim();
        const iterable = evalExpr(iterExpr, env, outputs);
        const items: PyVal[] = Array.isArray(iterable)
          ? iterable
          : typeof iterable === 'string'
          ? iterable.split('')
          : [];
        const bodyStart = idx + 1;
        const bodyEnd = findBlockEnd(bodyStart, stmt.indent);
        for (const item of items) {
          env.set(varName, item);
          record(stmt.lineNum, text, 'loop', `Next iteration: set ${varName} = ${formatVal(item)}.`, [varName], true);
          const sig = execRange(bodyStart, bodyEnd);
          if (sig === 'break') break;
        }
        idx = bodyEnd;
        continue;
      }

      // Compound assignment (+=, -=, *=, //=)
      const compMatch = text.match(/^([A-Za-z_]\w*)\s*(\+=|-=|\*=|\/\/=)\s*(.+)$/);
      if (compMatch) {
        const [, varName, op, rhsExpr] = compMatch;
        const cur = Number(env.get(varName) ?? 0);
        const rhs = evalExpr(rhsExpr, env, outputs);
        const nextVal =
          op === '+=' ? cur + Number(rhs) : op === '-=' ? cur - Number(rhs) : op === '*=' ? cur * Number(rhs) : Math.floor(cur / Number(rhs));
        env.set(varName, nextVal);
        record(stmt.lineNum, text, 'assign', `Updated ${varName} from ${cur} to ${formatVal(nextVal)} (${op} ${formatVal(rhs)}).`, [varName]);
        idx++;
        continue;
      }

      // Simple assignment (skip ==)
      const assignMatch = text.match(/^([A-Za-z_]\w*)\s*=(?!=)\s*(.+)$/);
      if (assignMatch) {
        const [, varName, rhsExpr] = assignMatch;
        const val = evalExpr(rhsExpr, env, outputs);
        const had = env.has(varName);
        env.set(varName, val);
        record(
          stmt.lineNum,
          text,
          'assign',
          had
            ? `Updated variable ${varName} to ${formatVal(val)}.`
            : `Created variable ${varName} = ${formatVal(val)}.`,
          [varName]
        );
        idx++;
        continue;
      }

      // Expression statement (e.g. print(...))
      const outBefore = outputs.length;
      evalExpr(text, env, outputs);
      if (outputs.length > outBefore) {
        record(stmt.lineNum, text, 'output', `Printed "${outputs[outputs.length - 1]}" to console.`);
      } else {
        record(stmt.lineNum, text, 'line', `Evaluated "${text}".`);
      }
      idx++;
    }
    return 'none';
  }

  try {
    execRange(0, lines.length);
    if (frames.length === 0) {
      record(1, '', 'done', 'Program has no executable statements.');
    } else {
      const last = lines[lines.length - 1];
      record(last?.lineNum ?? 1, 'Program complete', 'done', 'Finished executing all statements.');
    }
    return { frames, output: outputs };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Execution error';
    const lastLine = frames[frames.length - 1]?.line ?? 1;
    frames.push({
      step: frames.length + 1,
      line: lastLine,
      prevLine,
      codeLine: message,
      event: 'error',
      explanation: message,
      variables: snapshotVars(env, new Set()),
      output: [...outputs],
      callStack: ['<main>'],
    });
    return { frames, output: outputs, error: message };
  }
}

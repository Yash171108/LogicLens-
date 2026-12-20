import type { ExecutionFrame } from '../types';

type CType = 'int' | 'long' | 'float' | 'double' | 'char' | 'string' | 'int[]';

interface CVar {
  name: string;
  type: CType;
  value: number | string | number[];
}

interface Token {
  type: 'num' | 'str' | 'char' | 'id' | 'op' | 'punct';
  val: string;
}

const MULTI_OPS = new Set(['==', '!=', '<=', '>=', '&&', '||', '++', '--', '<<', '>>', '+=', '-=', '*=', '/=', '%=']);
const C_TYPES = new Set(['int', 'float', 'double', 'char', 'long', 'short', 'unsigned']);

function stripCommentsAndDirectives(source: string): { lines: string[]; lineNums: number[]; full: string } {
  const raw = source.split('\n');
  const out: string[] = [];
  let inBlock = false;
  for (let i = 0; i < raw.length; i++) {
    let line = raw[i];
    let clean = '';
    let j = 0;
    let inStr: string | null = null;
    while (j < line.length) {
      if (inBlock) {
        if (line[j] === '*' && line[j + 1] === '/') {
          inBlock = false;
          j += 2;
        } else {
          j++;
        }
        continue;
      }
      if (inStr) {
        clean += line[j];
        if (line[j] === '\\' && j + 1 < line.length) {
          clean += line[j + 1];
          j += 2;
          continue;
        }
        if (line[j] === inStr) inStr = null;
        j++;
        continue;
      }
      if (line[j] === '"' || line[j] === "'") {
        inStr = line[j];
        clean += line[j++];
        continue;
      }
      if (line[j] === '/' && line[j + 1] === '/') break;
      if (line[j] === '/' && line[j + 1] === '*') {
        inBlock = true;
        j += 2;
        continue;
      }
      clean += line[j++];
    }
    if (clean.trim().startsWith('#')) {
      out.push('');
    } else {
      out.push(clean);
    }
  }
  return { lines: out, lineNums: out.map((_, idx) => idx + 1), full: out.join('\n') };
}

interface LineTok extends Token {
  line: number;
}

function tokenizeC(sourceLines: string[]): LineTok[] {
  const tokens: LineTok[] = [];
  for (let li = 0; li < sourceLines.length; li++) {
    const s = sourceLines[li];
    const line = li + 1;
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '"' || ch === "'") {
        const q = ch;
        let val = '';
        i++;
        while (i < s.length && s[i] !== q) {
          if (s[i] === '\\' && i + 1 < s.length) {
            const nxt = s[i + 1];
            val += nxt === 'n' ? '\n' : nxt === 't' ? '\t' : nxt === '0' ? '\0' : nxt;
            i += 2;
          } else {
            val += s[i++];
          }
        }
        i++;
        tokens.push({ type: q === '"' ? 'str' : 'char', val, line });
        continue;
      }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(s[i + 1] || ''))) {
        let val = '';
        while (i < s.length && /[0-9.uUlLfF]/.test(s[i])) val += s[i++];
        tokens.push({ type: 'num', val, line });
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        let val = '';
        while (i < s.length && /[A-Za-z0-9_]/.test(s[i])) val += s[i++];
        tokens.push({ type: 'id', val, line });
        continue;
      }
      const two = s.slice(i, i + 2);
      if (MULTI_OPS.has(two)) {
        tokens.push({ type: 'op', val: two, line });
        i += 2;
        continue;
      }
      if ('+-*/%<>=!&|^~?:'.includes(ch)) {
        tokens.push({ type: 'op', val: ch, line });
        i++;
        continue;
      }
      if ('(){}[],;'.includes(ch)) {
        tokens.push({ type: 'punct', val: ch, line });
        i++;
        continue;
      }
      throw new Error(`Line ${line}: The symbol "${ch}" doesn't belong in C code. Remove it or check for a typo.`);
    }
  }
  return tokens;
}

interface EvalVal {
  val: number | string;
  isFloat: boolean;
}

function sizeOfType(t: string): number {
  switch (t) {
    case 'char': return 1;
    case 'short': return 2;
    case 'int': return 4;
    case 'float': return 4;
    case 'long': return 8;
    case 'double': return 8;
    default: return 4;
  }
}

function formatPrintf(fmt: string, args: EvalVal[]): string {
  let idx = 0;
  return fmt.replace(/%%|%(\.\d+)?(lld|ld|zu|d|i|f|lf|c|s)/g, (match, prec, spec) => {
    if (match === '%%') return '%';
    const arg = args[idx++];
    if (!arg) return match;
    if (spec === 's') return String(arg.val);
    if (spec === 'c') return typeof arg.val === 'number' ? String.fromCharCode(arg.val) : String(arg.val).slice(0, 1);
    const num = Number(arg.val);
    if (spec === 'f' || spec === 'lf') {
      const decimals = prec ? Number(prec.slice(1)) : 6;
      return num.toFixed(decimals);
    }
    return String(Math.trunc(num));
  });
}

function formatVarDisplay(v: CVar): string {
  if (Array.isArray(v.value)) return `{${v.value.join(', ')}}`;
  if (v.type === 'char' && typeof v.value === 'number') {
    const ch = v.value >= 32 && v.value <= 126 ? String.fromCharCode(v.value) : '';
    return ch ? `'${ch}' (${v.value})` : String(v.value);
  }
  if (typeof v.value === 'number' && !Number.isInteger(v.value)) {
    return Number(v.value.toFixed(6)).toString();
  }
  return String(v.value);
}

export function traceCCode(
  source: string,
  inputs: (string | number)[] = []
): { frames: ExecutionFrame[]; output: string[]; error?: string } {
  const trimmed = source.trim();
  if (!trimmed) {
    return {
      frames: [],
      output: [],
      error: 'Write your C program first, then click Visualize Execution.',
    };
  }

  const preprocessed = stripCommentsAndDirectives(source);
  const rawLines = source.split('\n');
  let tokens: LineTok[];
  try {
    tokens = tokenizeC(preprocessed.lines);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Syntax error';
    return { frames: [], output: [], error: msg };
  }

  const env = new Map<string, CVar>();
  const outputs: string[] = [];
  const frames: ExecutionFrame[] = [];
  let inputCursor = 0;
  let prevLine: number | null = null;
  let pos = 0;
  let skipDepth = 0;
  let returnHit = false;
  let breakHit = false;
  let continueHit = false;
  let gotoTarget: string | null = null;
  const labelMap = new Map<string, number>();
  for (let i = 0; i < tokens.length - 1; i++) {
    if (tokens[i].type === 'id' && tokens[i + 1].val === ':' && !['default', 'case'].includes(tokens[i].val)) {
      labelMap.set(tokens[i].val, i + 2);
    }
  }
  const MAX_STEPS = 260;

  const peek = (off = 0) => tokens[pos + off];
  const consume = () => tokens[pos++];
  const match = (val: string) => {
    if (peek()?.val === val) {
      pos++;
      return true;
    }
    return false;
  };
  const expect = (val: string) => {
    const t = peek();
    const errLine = t?.line ?? rawLines.length;
    if (!t || t.val !== val) {
      if (val === '}' && t?.val === ']') {
        throw new Error(`Line ${errLine}: You typed "]" instead of "}" — every "{" block in C needs to end with a curly brace "}".`);
      }
      if (val === '}') {
        throw new Error(
          t
            ? `Line ${errLine}: Missing a closing curly brace "}" before "${t.val}". Check that every "{" has a matching "}".`
            : `Line ${errLine}: You opened a "{" block and forgot to close it with "}" at the end of your program.`
        );
      }
      if (val === '{' && t?.val === '[') {
        throw new Error(`Line ${errLine}: You typed "[" instead of "{" — use curly braces "{ }" for main(), if, else, and loops.`);
      }
      if (val === ';') {
        throw new Error(`Line ${errLine}: Missing a semicolon ";" at the end of this line.`);
      }
      if (val === ')') {
        throw new Error(`Line ${errLine}: Missing a closing round bracket ")" to match your "(".`);
      }
      if (val === ']') {
        throw new Error(`Line ${errLine}: Missing a closing square bracket "]" for your array index.`);
      }
      throw new Error(
        `Line ${errLine}: Expected "${val}" here${t ? `, but found "${t.val}" instead` : ' before the end of your code'}.`
      );
    }
    pos++;
  };

  function snapshot(changed: string[]) {
    const changedSet = new Set(changed);
    return Array.from(env.values()).map((v) => ({
      name: v.name,
      type: v.type,
      value: formatVarDisplay(v),
      changed: changedSet.has(v.name),
      isList: Array.isArray(v.value),
      listItems: Array.isArray(v.value) ? v.value.map(String) : undefined,
    }));
  }

  function record(
    line: number,
    event: ExecutionFrame['event'],
    explanation: string,
    changed: string[] = [],
    conditionResult?: boolean
  ) {
    if (frames.length >= MAX_STEPS) {
      throw new Error('Your loop ran more than 260 times without stopping. Check your loop condition or make sure your counter updates (like i++).');
    }
    frames.push({
      step: frames.length + 1,
      line,
      prevLine,
      codeLine: (rawLines[line - 1] || '').trim(),
      event,
      explanation,
      variables: snapshot(changed),
      output: [...outputs],
      conditionResult,
      callStack: ['main()'],
    });
    prevLine = line;
  }

  function parseNumericLiteral(raw: string): EvalVal {
    const cleaned = raw.replace(/[uUlLfF]+$/, '');
    const isFloat = cleaned.includes('.');
    return { val: Number(cleaned), isFloat };
  }

  function setVar(name: string, nextNum: number, isFloat: boolean, changed: string[]) {
    const existing = env.get(name);
    if (!existing) {
      env.set(name, { name, type: isFloat ? 'float' : 'int', value: isFloat ? nextNum : Math.trunc(nextNum) });
    } else if (!Array.isArray(existing.value)) {
      existing.value =
        existing.type === 'float' || existing.type === 'double'
          ? nextNum
          : Math.trunc(nextNum);
    }
    changed.push(name);
  }

  function parseExpr(changed: string[]): EvalVal {
    return parseComma(changed);
  }

  function parseComma(changed: string[]): EvalVal {
    let v = parseAssign(changed);
    while (match(',')) {
      v = parseAssign(changed);
    }
    return v;
  }

  function parseAssign(changed: string[]): EvalVal {
    const t0 = peek();
    const t1 = peek(1);
    // Simple variable assignment: x = expr, x += expr, etc.
    if (t0?.type === 'id' && t1?.type === 'op' && ['=', '+=', '-=', '*=', '/=', '%='].includes(t1.val)) {
      const name = consume().val;
      const op = consume().val;
      const rhs = parseAssign(changed);
      if (skipDepth > 0) return rhs;
      const cur = env.get(name);
      const curNum = cur && !Array.isArray(cur.value) ? Number(cur.value) : 0;
      const rNum = Number(rhs.val);
      let res = rNum;
      if (op === '+=') res = curNum + rNum;
      else if (op === '-=') res = curNum - rNum;
      else if (op === '*=') res = curNum * rNum;
      else if (op === '/=') {
        if (rNum === 0) throw new Error(`Line ${t0.line}: You can't divide by 0. Make sure the right-hand value isn't zero.`);
        res = cur && (cur.type === 'float' || cur.type === 'double') ? curNum / rNum : Math.trunc(curNum / rNum);
      } else if (op === '%=') {
        if (rNum === 0) throw new Error(`Line ${t0.line}: You can't find a remainder when dividing by 0.`);
        res = Math.trunc(curNum) % Math.trunc(rNum);
      }
      setVar(name, res, rhs.isFloat || cur?.type === 'float' || cur?.type === 'double', changed);
      return { val: env.get(name)!.value as number, isFloat: cur?.type === 'float' || cur?.type === 'double' };
    }
    return parseTernary(changed);
  }

  function parseTernary(changed: string[]): EvalVal {
    const cond = parseLogOr(changed);
    if (match('?')) {
      const yes = Number(cond.val) !== 0;
      if (!yes) skipDepth++;
      const tVal = parseExpr(changed);
      if (!yes) skipDepth--;
      expect(':');
      if (yes) skipDepth++;
      const fVal = parseTernary(changed);
      if (yes) skipDepth--;
      const pick = yes ? tVal : fVal;
      return { val: pick.val, isFloat: tVal.isFloat || fVal.isFloat };
    }
    return cond;
  }

  function parseLogOr(changed: string[]): EvalVal {
    let left = parseLogAnd(changed);
    while (match('||')) {
      const sc = Number(left.val) !== 0;
      if (sc) skipDepth++;
      const right = parseLogAnd(changed);
      if (sc) skipDepth--;
      left = { val: sc || Number(right.val) !== 0 ? 1 : 0, isFloat: false };
    }
    return left;
  }

  function parseLogAnd(changed: string[]): EvalVal {
    let left = parseBitOr(changed);
    while (match('&&')) {
      const sc = Number(left.val) === 0;
      if (sc) skipDepth++;
      const right = parseBitOr(changed);
      if (sc) skipDepth--;
      left = { val: !sc && Number(right.val) !== 0 ? 1 : 0, isFloat: false };
    }
    return left;
  }

  function parseBitOr(changed: string[]): EvalVal {
    let left = parseBitXor(changed);
    while (match('|')) {
      const r = parseBitXor(changed);
      left = { val: Math.trunc(Number(left.val)) | Math.trunc(Number(r.val)), isFloat: false };
    }
    return left;
  }

  function parseBitXor(changed: string[]): EvalVal {
    let left = parseBitAnd(changed);
    while (match('^')) {
      const r = parseBitAnd(changed);
      left = { val: Math.trunc(Number(left.val)) ^ Math.trunc(Number(r.val)), isFloat: false };
    }
    return left;
  }

  function parseBitAnd(changed: string[]): EvalVal {
    let left = parseEquality(changed);
    while (match('&')) {
      const r = parseEquality(changed);
      left = { val: Math.trunc(Number(left.val)) & Math.trunc(Number(r.val)), isFloat: false };
    }
    return left;
  }

  function parseEquality(changed: string[]): EvalVal {
    let left = parseRelational(changed);
    while (peek()?.val === '==' || peek()?.val === '!=') {
      const op = consume().val;
      const r = parseRelational(changed);
      const eq =
        typeof left.val === 'string' && typeof r.val === 'string'
          ? left.val === r.val
          : Number(left.val) === Number(r.val);
      left = { val: op === '==' ? (eq ? 1 : 0) : eq ? 0 : 1, isFloat: false };
    }
    return left;
  }

  function parseRelational(changed: string[]): EvalVal {
    let left = parseShift(changed);
    while (['<', '<=', '>', '>='].includes(peek()?.val || '')) {
      const op = consume().val;
      const r = parseShift(changed);
      const a = Number(left.val);
      const b = Number(r.val);
      let ok = false;
      if (op === '<') ok = a < b;
      else if (op === '<=') ok = a <= b;
      else if (op === '>') ok = a > b;
      else if (op === '>=') ok = a >= b;
      left = { val: ok ? 1 : 0, isFloat: false };
    }
    return left;
  }

  function parseShift(changed: string[]): EvalVal {
    let left = parseAdd(changed);
    while (peek()?.val === '<<' || peek()?.val === '>>') {
      const op = consume().val;
      const r = parseAdd(changed);
      const a = Math.trunc(Number(left.val));
      const b = Math.trunc(Number(r.val));
      left = { val: op === '<<' ? a << b : a >> b, isFloat: false };
    }
    return left;
  }

  function parseAdd(changed: string[]): EvalVal {
    let left = parseMul(changed);
    while (peek()?.val === '+' || peek()?.val === '-') {
      const op = consume().val;
      const r = parseMul(changed);
      const isFloat = left.isFloat || r.isFloat;
      const val = op === '+' ? Number(left.val) + Number(r.val) : Number(left.val) - Number(r.val);
      left = { val, isFloat };
    }
    return left;
  }

  function parseMul(changed: string[]): EvalVal {
    let left = parseUnary(changed);
    while (['*', '/', '%'].includes(peek()?.val || '')) {
      const opTok = consume();
      const op = opTok.val;
      const r = parseUnary(changed);
      if (skipDepth > 0) { left = { val: 0, isFloat: false }; continue; }
      const isFloat = left.isFloat || r.isFloat;
      const a = Number(left.val);
      const b = Number(r.val);
      if (op === '*') {
        left = { val: a * b, isFloat };
      } else if (op === '/') {
        if (b === 0) {
          if (isFloat) left = { val: a / b, isFloat: true };
          else throw new Error(`Line ${opTok.line}: You can't divide a whole number by 0. Check the value after "/".`);
        } else {
          left = { val: isFloat ? a / b : Math.trunc(a / b), isFloat };
        }
      } else {
        if (b === 0) throw new Error(`Line ${opTok.line}: You can't use % with 0 because dividing by 0 is not allowed.`);
        left = { val: Math.trunc(a) % Math.trunc(b), isFloat: false };
      }
    }
    return left;
  }

  function parseUnary(changed: string[]): EvalVal {
    const t = peek();
    if (!t) return { val: 0, isFloat: false };

    // Cast: (float)x, (int)x, (double)x
    if (t.val === '(' && peek(1)?.type === 'id' && C_TYPES.has(peek(1)!.val) && peek(2)?.val === ')') {
      consume();
      const typeName = consume().val;
      consume();
      const inner = parseUnary(changed);
      if (typeName === 'float' || typeName === 'double') return { val: Number(inner.val), isFloat: true };
      return { val: Math.trunc(Number(inner.val)), isFloat: false };
    }

    // sizeof(...) — never evaluates runtime side effects!
    if (t.type === 'id' && t.val === 'sizeof') {
      consume();
      if (match('(')) {
        const inner = peek();
        let bytes = 4;
        if (inner && C_TYPES.has(inner.val)) {
          bytes = sizeOfType(inner.val);
        } else if (inner && inner.type === 'id' && env.has(inner.val)) {
          const v = env.get(inner.val)!;
          bytes = Array.isArray(v.value) ? v.value.length * 4 : sizeOfType(v.type);
        } else if (inner && inner.type === 'num') {
          bytes = inner.val.includes('.') ? 8 : 4;
        } else if (inner && inner.type === 'char') {
          bytes = 4; // In C, char literals have type int
        }
        let depth = 1;
        while (pos < tokens.length && depth > 0) {
          const tk = consume();
          if (tk.val === '(') depth++;
          else if (tk.val === ')') depth--;
        }
        return { val: bytes, isFloat: false };
      }
      return { val: 4, isFloat: false };
    }

    // Pre-increment / Pre-decrement
    if (t.val === '++' || t.val === '--') {
      const op = consume().val;
      const idTok = consume();
      const cur = env.get(idTok.val);
      const curVal = cur && !Array.isArray(cur.value) ? Number(cur.value) : 0;
      const nextVal = op === '++' ? curVal + 1 : curVal - 1;
      if (skipDepth === 0) setVar(idTok.val, nextVal, cur?.type === 'float' || cur?.type === 'double', changed);
      return { val: nextVal, isFloat: cur?.type === 'float' || cur?.type === 'double' };
    }

    if (t.val === '+') { consume(); return parseUnary(changed); }
    if (t.val === '-') {
      consume();
      const v = parseUnary(changed);
      return { val: -Number(v.val), isFloat: v.isFloat };
    }
    if (t.val === '!') {
      consume();
      const v = parseUnary(changed);
      return { val: Number(v.val) === 0 ? 1 : 0, isFloat: false };
    }
    if (t.val === '~') {
      consume();
      const v = parseUnary(changed);
      return { val: ~Math.trunc(Number(v.val)), isFloat: false };
    }
    if (t.val === '&') {
      consume();
      // Address-of used in scanf
      const id = peek();
      if (id?.type === 'id') {
        consume();
        return { val: id.val, isFloat: false };
      }
      return parseUnary(changed);
    }
    return parsePostfix(changed);
  }

  function parsePostfix(changed: string[]): EvalVal {
    const startTok = peek();
    let v = parsePrimary(changed);

    // Post-increment / Post-decrement
    if ((peek()?.val === '++' || peek()?.val === '--') && startTok?.type === 'id') {
      const op = consume().val;
      const cur = env.get(startTok.val);
      const oldVal = cur && !Array.isArray(cur.value) ? Number(cur.value) : Number(v.val);
      const nextVal = op === '++' ? oldVal + 1 : oldVal - 1;
      if (skipDepth === 0) setVar(startTok.val, nextVal, cur?.type === 'float' || cur?.type === 'double', changed);
      v = { val: oldVal, isFloat: v.isFloat };
    }
    return v;
  }

  function parsePrimary(changed: string[]): EvalVal {
    const t = peek();
    if (!t) throw new Error(`Line ${rawLines.length}: This line looks incomplete — finish the math expression or remove the extra operator.`);
    if (t.type === 'num') { consume(); return parseNumericLiteral(t.val); }
    if (t.type === 'str') { consume(); return { val: t.val, isFloat: false }; }
    if (t.type === 'char') { consume(); return { val: t.val.charCodeAt(0) || 0, isFloat: false }; }
    if (match('(')) {
      const v = parseExpr(changed);
      expect(')');
      return v;
    }
    if (t.type === 'id') {
      consume();
      // Function call
      if (match('(')) {
        const args: EvalVal[] = [];
        const rawArgNames: string[] = [];
        if (!match(')')) {
          do {
            if (t.val === 'scanf' && peek()?.val === '&' && peek(1)?.type === 'id') {
              consume();
              const nm = consume().val;
              rawArgNames.push(nm);
              args.push({ val: nm, isFloat: false });
            } else {
              args.push(parseAssign(changed));
            }
          } while (match(','));
          expect(')');
        }
        if (skipDepth > 0) return { val: 0, isFloat: false };
        return callCBuiltin(t.val, args, rawArgNames, changed);
      }

      // Array indexing
      if (match('[')) {
        const idxVal = Math.trunc(Number(parseExpr(changed).val));
        expect(']');
        const arrVar = env.get(t.val);
        if (arrVar && Array.isArray(arrVar.value)) {
          return { val: arrVar.value[idxVal] ?? 0, isFloat: false };
        }
        return { val: 0, isFloat: false };
      }

      const v = env.get(t.val);
      if (!v) {
        if (skipDepth > 0) return { val: 0, isFloat: false };
        throw new Error(`Line ${t.line}: "${t.val}" isn't created yet. Declare it first (for example: int ${t.val};) or check its spelling.`);
      }
      if (Array.isArray(v.value)) return { val: 0, isFloat: false };
      return { val: v.value, isFloat: v.type === 'float' || v.type === 'double' };
    }
    if (t.val === ']') {
      throw new Error(`Line ${t.line}: You typed "]" instead of "}" — every "{" block in C needs to end with a curly brace "}".`);
    }
    if (t.val === '[') {
      throw new Error(`Line ${t.line}: You typed "[" instead of "{" — use curly braces "{ }" to group code blocks.`);
    }
    if (t.val === '}') {
      throw new Error(`Line ${t.line}: Extra closing brace "}" found here. Check if every "}" matches an earlier "{".`);
    }
    if (t.val === ';') {
      throw new Error(`Line ${t.line}: Something is missing before this semicolon ";".`);
    }
    throw new Error(`Line ${t.line}: "${t.val}" doesn't fit here. Check the line for a typo or missing bracket.`);
  }

  function callCBuiltin(name: string, args: EvalVal[], scanfTargets: string[], changed: string[]): EvalVal {
    switch (name) {
      case 'printf': {
        const fmt = String(args[0]?.val ?? '');
        const text = formatPrintf(fmt, args.slice(1));
        const parts = text.split('\n');
        for (let i = 0; i < parts.length; i++) {
          if (i === 0 && outputs.length > 0 && !outputs[outputs.length - 1].endsWith('\n')) {
            if (parts[0]) outputs[outputs.length - 1] += parts[0];
          } else if (parts[i].length > 0 || i < parts.length - 1) {
            outputs.push(parts[i]);
          }
        }
        return { val: text.length, isFloat: false };
      }
      case 'scanf': {
        for (const varName of scanfTargets) {
          const rawInput = inputs[inputCursor++] ?? 0;
          const v = env.get(varName);
          const num = Number(rawInput);
          const val = Number.isNaN(num) ? (String(rawInput).charCodeAt(0) || 0) : num;
          setVar(varName, val, v?.type === 'float' || v?.type === 'double', changed);
        }
        return { val: scanfTargets.length, isFloat: false };
      }
      case 'abs': return { val: Math.abs(Math.trunc(Number(args[0]?.val ?? 0))), isFloat: false };
      case 'fabs': return { val: Math.abs(Number(args[0]?.val ?? 0)), isFloat: true };
      case 'sqrt': return { val: Math.sqrt(Number(args[0]?.val ?? 0)), isFloat: true };
      case 'pow': return { val: Math.pow(Number(args[0]?.val ?? 0), Number(args[1]?.val ?? 1)), isFloat: true };
      case 'ceil': return { val: Math.ceil(Number(args[0]?.val ?? 0)), isFloat: true };
      case 'floor': return { val: Math.floor(Number(args[0]?.val ?? 0)), isFloat: true };
      case 'toupper': {
        const c = Number(args[0]?.val ?? 0);
        return { val: c >= 97 && c <= 122 ? c - 32 : c, isFloat: false };
      }
      case 'tolower': {
        const c = Number(args[0]?.val ?? 0);
        return { val: c >= 65 && c <= 90 ? c + 32 : c, isFloat: false };
      }
      default:
        throw new Error(`The function "${name}()" isn't supported in this tracer. Try printf, scanf, abs, fabs, sqrt, pow, ceil, floor, toupper, or tolower.`);
    }
  }

  function isDeclarationStart(): boolean {
    const t = peek();
    return Boolean(t?.type === 'id' && C_TYPES.has(t.val));
  }

  function parseDeclaration(expectSemi = true): void {
    const line = peek()?.line ?? 1;
    let typeName = consume().val as CType;
    // Handle `long long`
    if (typeName === 'long' && peek()?.val === 'long') consume();
    if ((typeName as string) === 'unsigned' && peek() && C_TYPES.has(peek()!.val)) {
      typeName = consume().val as CType;
    }

    const changed: string[] = [];
    const declaredNotes: string[] = [];

    do {
      const nameTok = consume();
      const name = nameTok.val;

      // Array declaration: int arr[3] = {250, 150, 110};
      if (match('[')) {
        let len = 0;
        if (peek()?.val !== ']') len = Math.trunc(Number(parseExpr(changed).val));
        expect(']');
        const items: number[] = [];
        if (match('=')) {
          expect('{');
          if (!match('}')) {
            do {
              items.push(Number(parseAssign(changed).val));
            } while (match(','));
            expect('}');
          }
        }
        while (items.length < len) items.push(0);
        env.set(name, { name, type: 'int[]', value: items });
        changed.push(name);
        declaredNotes.push(`${name} = {${items.join(', ')}}`);
        continue;
      }

      if (match('=')) {
        const val = parseAssign(changed);
        const stored = typeName === 'float' || typeName === 'double' ? Number(val.val) : Math.trunc(Number(val.val));
        env.set(name, { name, type: typeName, value: stored });
        changed.push(name);
        declaredNotes.push(`${name} = ${formatVarDisplay(env.get(name)!)}`);
      } else {
        env.set(name, { name, type: typeName, value: 0 });
        changed.push(name);
        declaredNotes.push(`${name} (initialized to 0)`);
      }
    } while (match(','));

    if (expectSemi) expect(';');
    record(line, 'assign', `Declared ${typeName}: ${declaredNotes.join(', ')}.`, changed);
  }

  function skipStatement(): void {
    if (match('{')) {
      let depth = 1;
      while (pos < tokens.length && depth > 0) {
        const tk = consume();
        if (tk.val === '{') depth++;
        else if (tk.val === '}') depth--;
      }
      return;
    }
    if (peek()?.val === 'if') {
      consume();
      if (match('(')) {
        let d = 1;
        while (pos < tokens.length && d > 0) {
          const tk = consume();
          if (tk.val === '(') d++;
          else if (tk.val === ')') d--;
        }
      }
      skipStatement();
      if (match('else')) skipStatement();
      return;
    }
    if (peek()?.val === 'for' || peek()?.val === 'while') {
      consume();
      if (match('(')) {
        let d = 1;
        while (pos < tokens.length && d > 0) {
          const tk = consume();
          if (tk.val === '(') d++;
          else if (tk.val === ')') d--;
        }
      }
      skipStatement();
      return;
    }
    while (pos < tokens.length && !match(';')) pos++;
  }

  function findBlockEndPos(openBracePos: number): number {
    let p = openBracePos + 1;
    let d = 1;
    while (p < tokens.length && d > 0) {
      if (tokens[p].val === '{') d++;
      else if (tokens[p].val === '}') d--;
      p++;
    }
    return p;
  }

  function execStatement(): void {
    if (pos >= tokens.length || returnHit || breakHit || continueHit || gotoTarget) return;
    const t = peek()!;
    const line = t.line;

    if (t.type === 'id' && peek(1)?.val === ':' && !['default', 'case'].includes(t.val)) {
      consume();
      consume();
      record(line, 'line', `Entered label "${t.val}:".`);
      return;
    }

    if (t.type === 'id' && t.val === 'goto') {
      consume();
      const lbl = consume().val;
      match(';');
      if (!labelMap.has(lbl)) throw new Error(`Line ${line}: Unknown label "${lbl}"`);
      record(line, 'loop', `goto ${lbl}; — jumping directly to label "${lbl}:".`);
      gotoTarget = lbl;
      return;
    }

    if (match(';')) {
      record(line, 'line', 'Empty statement (;).');
      return;
    }

    if (t.val === '{') {
      consume();
      while (pos < tokens.length && peek()?.val !== '}' && !returnHit && !breakHit && !continueHit && !gotoTarget) {
        execStatement();
      }
      if (peek()?.val === '}') consume();
      return;
    }

    if (t.val === 'return') {
      consume();
      const ch: string[] = [];
      let rv = '0';
      if (peek()?.val !== ';') {
        rv = String(parseExpr(ch).val);
      }
      match(';');
      record(line, 'done', `return ${rv}; — exiting main().`, ch);
      returnHit = true;
      return;
    }

    if (t.val === 'break') {
      consume();
      match(';');
      record(line, 'loop', 'break; — exits the current loop/switch immediately.');
      breakHit = true;
      return;
    }

    if (t.val === 'continue') {
      consume();
      match(';');
      record(line, 'loop', 'continue; — jumps to the next loop iteration.');
      continueHit = true;
      return;
    }

    if (t.val === 'if') {
      consume();
      expect('(');
      const ch: string[] = [];
      const cond = parseExpr(ch);
      expect(')');
      const truth = Number(cond.val) !== 0;
      record(
        line,
        'condition',
        `Condition evaluated to ${truth ? 'TRUE (non-zero)' : 'FALSE (0)'}.`,
        ch,
        truth
      );
      if (truth) {
        execStatement();
        if (match('else')) skipStatement();
      } else {
        skipStatement();
        if (match('else')) execStatement();
      }
      return;
    }

    if (t.val === 'while') {
      consume();
      const condStart = pos;
      let guard = 0;
      while (guard++ < 150) {
        pos = condStart;
        expect('(');
        const ch: string[] = [];
        const cond = parseExpr(ch);
        expect(')');
        const truth = Number(cond.val) !== 0;
        const bodyStart = pos;
        record(
          line,
          'loop',
          `while check → ${truth ? 'TRUE (enter loop body)' : 'FALSE (exit loop)'}.`,
          ch,
          truth
        );
        if (!truth) {
          skipStatement();
          break;
        }
        execStatement();
        if (returnHit) break;
        if (breakHit) {
          breakHit = false;
          pos = bodyStart;
          skipStatement();
          break;
        }
        if (continueHit) {
          continueHit = false;
        }
      }
      return;
    }

    if (t.val === 'do') {
      consume();
      const bodyStart = pos;
      let guard = 0;
      while (guard++ < 150) {
        pos = bodyStart;
        execStatement();
        if (returnHit) break;
        if (breakHit) {
          breakHit = false;
          pos = bodyStart;
          skipStatement();
          if (match('while')) {
            expect('(');
            let d = 1;
            while (pos < tokens.length && d > 0) {
              const tk = consume();
              if (tk.val === '(') d++;
              else if (tk.val === ')') d--;
            }
            match(';');
          }
          break;
        }
        if (continueHit) continueHit = false;
        expect('while');
        const condLine = peek()?.line ?? line;
        expect('(');
        const ch: string[] = [];
        const cond = parseExpr(ch);
        expect(')');
        match(';');
        const afterLoop = pos;
        const truth = Number(cond.val) !== 0;
        record(
          condLine,
          'loop',
          `do..while check → ${truth ? 'TRUE (repeat body)' : 'FALSE (exit loop)'}.`,
          ch,
          truth
        );
        if (!truth) {
          pos = afterLoop;
          break;
        }
      }
      return;
    }

    if (t.val === 'for') {
      consume();
      expect('(');
      // Init
      if (isDeclarationStart()) {
        parseDeclaration(true);
      } else if (!match(';')) {
        const ch: string[] = [];
        parseExpr(ch);
        expect(';');
        if (ch.length) record(line, 'assign', `Loop init updated: ${ch.join(', ')}.`, ch);
      }
      const condPos = pos;
      // Skip to updatePos
      while (pos < tokens.length && tokens[pos].val !== ';') pos++;
      const hasCond = pos > condPos;
      expect(';');
      const updatePos = pos;
      let depth = 1;
      while (pos < tokens.length && depth > 0) {
        if (tokens[pos].val === '(') depth++;
        else if (tokens[pos].val === ')') depth--;
        if (depth > 0) pos++;
      }
      const hasUpdate = pos > updatePos;
      expect(')');
      const bodyStart = pos;

      let guard = 0;
      while (guard++ < 150) {
        let truth = true;
        const ch: string[] = [];
        if (hasCond) {
          pos = condPos;
          truth = Number(parseExpr(ch).val) !== 0;
        }
        record(
          line,
          'loop',
          `for condition → ${truth ? 'TRUE (run body)' : 'FALSE (exit loop)'}.`,
          ch,
          truth
        );
        if (!truth) {
          pos = bodyStart;
          skipStatement();
          break;
        }
        pos = bodyStart;
        execStatement();
        if (returnHit) break;
        if (breakHit) {
          breakHit = false;
          pos = bodyStart;
          skipStatement();
          break;
        }
        if (continueHit) continueHit = false;
        if (hasUpdate) {
          pos = updatePos;
          const updCh: string[] = [];
          parseExpr(updCh);
          if (updCh.length) record(line, 'assign', `Loop update: ${updCh.join(', ')}.`, updCh);
        }
      }
      return;
    }

    if (t.val === 'switch') {
      consume();
      expect('(');
      const ch: string[] = [];
      const target = Math.trunc(Number(parseExpr(ch).val));
      expect(')');
      expect('{');
      const switchEnd = findBlockEndPos(pos - 1);
      record(line, 'condition', `switch (${target}) — jumping to matching case.`, ch, true);

      // Scan cases inside switch
      let matchedPos = -1;
      let defaultPos = -1;
      let scan = pos;
      let d = 0;
      while (scan < switchEnd - 1) {
        const tk = tokens[scan];
        if (tk.val === '{') d++;
        else if (tk.val === '}') d--;
        else if (d === 0 && tk.val === 'case') {
          const valTok = tokens[scan + 1];
          const caseVal = valTok?.type === 'char' ? valTok.val.charCodeAt(0) : Number(valTok?.val);
          let colon = scan + 2;
          while (colon < switchEnd && tokens[colon].val !== ':') colon++;
          if (caseVal === target && matchedPos === -1) matchedPos = colon + 1;
        } else if (d === 0 && tk.val === 'default') {
          let colon = scan + 1;
          while (colon < switchEnd && tokens[colon].val !== ':') colon++;
          defaultPos = colon + 1;
        }
        scan++;
      }

      const startExec = matchedPos !== -1 ? matchedPos : defaultPos;
      if (startExec !== -1) {
        pos = startExec;
        while (pos < switchEnd - 1 && !returnHit && !breakHit && !continueHit) {
          if (peek()?.val === 'case') {
            while (pos < switchEnd && !match(':')) pos++;
            continue;
          }
          if (peek()?.val === 'default') {
            consume();
            match(':');
            continue;
          }
          execStatement();
        }
        if (breakHit) breakHit = false;
      }
      pos = switchEnd;
      return;
    }

    if (isDeclarationStart()) {
      parseDeclaration(true);
      return;
    }

    const ch: string[] = [];
    const outBefore = outputs.length;
    parseExpr(ch);
    match(';');
    if (outputs.length > outBefore) {
      record(line, 'output', `printf output: "${outputs[outputs.length - 1]}"`, ch);
    } else if (ch.length > 0) {
      record(line, 'assign', `Updated ${ch.join(', ')}.`, ch);
    } else {
      record(line, 'line', `Executed statement at line ${line}.`);
    }
  }

  try {
    // Enter main() if present, else execute top-level statements
    const mainIdx = tokens.findIndex((tk) => tk.type === 'id' && tk.val === 'main');
    if (mainIdx !== -1) {
      pos = mainIdx + 1;
      if (match('(')) {
        while (pos < tokens.length && !match(')')) pos++;
      }
      if (peek()?.val === '{') {
        execStatement();
        while (gotoTarget && labelMap.has(gotoTarget) && !returnHit) {
          pos = labelMap.get(gotoTarget)!;
          gotoTarget = null;
          while (pos < tokens.length && peek()?.val !== '}' && !returnHit && !gotoTarget) {
            execStatement();
          }
        }
      }
    } else {
      while (pos < tokens.length && !returnHit) execStatement();
    }
    if (frames.length === 0) {
      record(1, 'done', 'Program finished with no executable statements.');
    } else if (!returnHit) {
      const lastLine = Math.min(rawLines.length, prevLine ?? 1);
      record(lastLine, 'done', 'Program finished cleanly.');
    }
    return { frames, output: outputs };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Something went wrong while running your C code.';
    const lineMatch = msg.match(/^Line\s+(\d+):/i);
    const errLine = lineMatch ? Math.max(1, Math.min(rawLines.length, Number(lineMatch[1]))) : (prevLine ?? 1);
    record(errLine, 'error', msg);
    return { frames, output: outputs, error: msg };
  }
}

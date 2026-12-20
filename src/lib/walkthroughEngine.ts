import type { Question } from '../types';

export type WalkthroughLens = 'number' | 'story' | 'science';

export interface LensTile {
  value: string;
  sub?: string;
  active?: boolean;
  empty?: boolean;
  highlight?: 'accent' | 'warm' | 'cool' | 'none';
}

export interface WalkthroughStep {
  title: string;
  codeSnippet: string;
  why: string;
  number: {
    leftTitle: string;
    leftTiles: LensTile[];
    rightTitle: string;
    rightTiles: LensTile[];
    arrow?: string;
    tableHeaders: string[];
    tableRow: string[];
  };
  story: {
    heading: string;
    leftTitle: string;
    leftTiles: LensTile[];
    arrow: string;
    rightTitle: string;
    rightTiles: LensTile[];
    narration: string;
  };
  science: {
    heading: string;
    leftTitle: string;
    leftTiles: LensTile[];
    arrow: string;
    rightTitle: string;
    rightTiles: LensTile[];
    narration: string;
  };
}

const PLACE_NAMES = ['Ones', 'Tens', 'Hundreds', 'Thousands', 'Ten-K', 'Hundred-K'];
const DNA_BASES = ['Base A', 'Base T', 'Base C', 'Base G'];

function getNum(inputValues: Record<string, string>, question: Question, index: number, fallback: number): number {
  const def = question.sampleInputs[index];
  if (!def) return fallback;
  const raw = inputValues[def.name] ?? def.defaultValue;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function digitsOf(n: number): string[] {
  const clean = Math.abs(Math.trunc(n));
  return String(clean).split('');
}

function placeTiles(numVal: number, emptyLabel = '0', activeLast = false): LensTile[] {
  const digits = digitsOf(numVal);
  if (digits.length === 1 && digits[0] === '0') {
    return [{ value: emptyLabel, sub: 'Ones', empty: true }];
  }
  const len = digits.length;
  return digits.map((d, i) => ({
    value: d,
    sub: PLACE_NAMES[len - 1 - i] || `10^${len - 1 - i}`,
    active: activeLast && i === len - 1,
    highlight: activeLast && i === len - 1 ? 'accent' : 'none',
  }));
}

function baseLabelForDigit(d: string, fallbackIdx: number): string {
  const n = Number(d);
  if (Number.isFinite(n) && n >= 1 && n <= 4) {
    return DNA_BASES[n - 1];
  }
  return DNA_BASES[(Number.isFinite(n) ? Math.abs(n) : fallbackIdx) % 4];
}

// ── 1. Reverse a Number / Palindrome (matches uploaded screenshots directly!) ──
function buildReverseWalkthrough(question: Question, inputValues: Record<string, string>): WalkthroughStep[] {
  const startNum = Math.max(0, Math.trunc(getNum(inputValues, question, 0, 1234)));
  const origDigits = digitsOf(startNum);
  const steps: WalkthroughStep[] = [];
  const isPalindromeCheck = question.id === 'lp-13' || /palindrome/i.test(question.shortTitle);

  let n = startNum;
  let rev = 0;
  const liftedPeople: string[] = [];
  const synthBases: { value: string; sub: string }[] = [];

  // Step 1: Start
  steps.push({
    title: `Start: n = ${startNum}, rev = 0`,
    codeSnippet: `int n = ${startNum}, rev = 0, digit;`,
    why: 'We start rev at 0 so it acts as an empty builder ready to receive digits one by one.',
    number: {
      leftTitle: `Remaining n (${n})`,
      leftTiles: origDigits.map((d) => ({ value: d })),
      rightTitle: 'Reversed rev (0)',
      rightTiles: [{ value: '0', sub: 'Ones', empty: true }],
      arrow: '→',
      tableHeaders: ['Iteration', 'n (after /10)', 'digit (n % 10)', 'rev (rev * 10 + digit)'],
      tableRow: ['Start', String(startNum), '-', '0'],
    },
    story: {
      heading: 'Story Lens: Elevator Queue Reversal',
      leftTitle: 'Waiting Line (back exits first)',
      leftTiles: origDigits.map((d) => ({ value: `P${d}` })),
      arrow: '→',
      rightTitle: 'Inside Lift (everyone slides back ×10)',
      rightTiles: [{ value: 'Empty', empty: true }],
      narration: `${origDigits.length} ${origDigits.length === 1 ? 'person' : 'people'} [${origDigits.join(', ')}] wait in a narrow elevator queue. The lift is empty (0). The person closest to the door (${origDigits[origDigits.length - 1]}) will exit first!`,
    },
    science: {
      heading: "Science Lens (Biology): Reading a DNA Strand 3' → 5'",
      leftTitle: "Template Strand 5' → 3'",
      leftTiles: origDigits.map((d, idx) => ({ value: d, sub: baseLabelForDigit(d, idx) })),
      arrow: '⇒',
      rightTitle: 'Synthesized Reverse Strand',
      rightTiles: [{ value: '0', sub: '—', empty: true }],
      narration: `Think of a DNA strand with bases [${origDigits.join('-')}] read from the 3' end toward the 5' end. The polymerase starts with an empty complementary strand (0).`,
    },
  });

  // Special case: 0
  if (n === 0) {
    steps.push({
      title: 'Loop skipped: n is 0',
      codeSnippet: 'while (n != 0) // false',
      why: 'Because n is already 0, there are no digits left to peel off, so rev remains 0.',
      number: {
        leftTitle: 'Remaining n (0)',
        leftTiles: [{ value: '0', empty: true }],
        rightTitle: 'Reversed rev (0)',
        rightTiles: [{ value: '0', sub: 'Ones', active: true }],
        arrow: '=',
        tableHeaders: ['Iteration', 'n (after /10)', 'digit (n % 10)', 'rev (rev * 10 + digit)'],
        tableRow: ['Done', '0', '-', '0'],
      },
      story: {
        heading: 'Story Lens: Elevator Queue Reversal',
        leftTitle: 'Waiting Line',
        leftTiles: [{ value: 'Empty', empty: true }],
        arrow: '→',
        rightTitle: 'Inside Lift',
        rightTiles: [{ value: '0', active: true }],
        narration: 'No one is waiting in line, so the elevator stays at 0.',
      },
      science: {
        heading: "Science Lens (Biology): Reading a DNA Strand 3' → 5'",
        leftTitle: 'Template Strand',
        leftTiles: [{ value: '—', empty: true }],
        arrow: '⇒',
        rightTitle: 'Synthesized Reverse Strand',
        rightTiles: [{ value: '0', sub: '—', active: true }],
        narration: 'No bases remain on the template strand, so synthesis ends immediately.',
      },
    });
    return steps;
  }

  let iter = 1;
  while (n > 0 && iter <= 6) {
    const digit = n % 10;
    const prevN = n;
    const prevRev = rev;
    const nextRev = prevRev * 10 + digit;
    const nextN = Math.floor(n / 10);
    const remBeforeDigits = digitsOf(prevN);
    const remAfterDigits = nextN > 0 ? digitsOf(nextN) : [];
    const baseSub = baseLabelForDigit(String(digit), iter - 1);

    // Sub-step A: Extract last digit with % 10
    steps.push({
      title: `Round ${iter} — Peel last digit: ${digit} (${prevN} % 10)`,
      codeSnippet: `digit = n % 10;  // ${prevN} % 10 = ${digit}`,
      why: `Modulo 10 isolates the rightmost digit (${digit}) without losing the rest of n yet.`,
      number: {
        leftTitle: `Remaining n (${prevN})`,
        leftTiles: remBeforeDigits.map((d, i) => ({
          value: d,
          active: i === remBeforeDigits.length - 1,
          highlight: i === remBeforeDigits.length - 1 ? 'accent' : 'none',
        })),
        rightTitle: `Picked digit (${digit})`,
        rightTiles: [
          ...placeTiles(prevRev, '0', false),
          { value: `+${digit}`, sub: 'next', active: true, highlight: 'warm' },
        ],
        arrow: '% 10',
        tableHeaders: ['Iteration', 'n (after /10)', 'digit (n % 10)', 'rev (rev * 10 + digit)'],
        tableRow: [`Round ${iter}a`, String(prevN), String(digit), String(prevRev)],
      },
      story: {
        heading: 'Story Lens: Elevator Queue Reversal',
        leftTitle: 'Waiting Line (back exits first)',
        leftTiles: remBeforeDigits.map((d, i) => ({
          value: `P${d}`,
          active: i === remBeforeDigits.length - 1,
          highlight: i === remBeforeDigits.length - 1 ? 'warm' : 'none',
        })),
        arrow: `P${digit} →`,
        rightTitle: 'Inside Lift (making room)',
        rightTiles:
          liftedPeople.length > 0
            ? liftedPeople.map((p) => ({ value: p }))
            : [{ value: 'Empty', empty: true }],
        narration: `Person P${digit} steps out from the front of the waiting line and prepares to enter the lift!`,
      },
      science: {
        heading: "Science Lens (Biology): Reading a DNA Strand 3' → 5'",
        leftTitle: "Template Strand 5' → 3'",
        leftTiles: remBeforeDigits.map((d, i) => ({
          value: d,
          sub: baseLabelForDigit(d, i),
          active: i === remBeforeDigits.length - 1,
          highlight: i === remBeforeDigits.length - 1 ? 'cool' : 'none',
        })),
        arrow: `${digit} ⇒`,
        rightTitle: 'Synthesized Reverse Strand',
        rightTiles:
          synthBases.length > 0
            ? synthBases.map((b) => ({ value: b.value, sub: b.sub }))
            : [{ value: '0', sub: '—', empty: true }],
        narration: `Polymerase locks onto the 3' tip base [${digit} ${baseSub}] and reads it off the template strand.`,
      },
    });

    liftedPeople.push(`P${digit}`);
    synthBases.push({ value: String(digit), sub: baseSub });
    rev = nextRev;
    n = nextN;

    // Sub-step B: Append to rev and shrink n with / 10
    steps.push({
      title: `Round ${iter} — Shift rev & shrink n: rev = ${rev}, n = ${n}`,
      codeSnippet: `rev = rev * 10 + digit;  n = n / 10;`,
      why: `Multiplying rev (${prevRev}) by 10 shifts existing digits left to open the Ones spot for ${digit}. Integer division /10 drops ${digit} from n.`,
      number: {
        leftTitle: `Remaining n (${n})`,
        leftTiles:
          remAfterDigits.length > 0
            ? remAfterDigits.map((d) => ({ value: d }))
            : [{ value: '0', sub: 'done', empty: true }],
        rightTitle: `Reversed rev (${rev})`,
        rightTiles: placeTiles(rev, '0', true),
        arrow: `×10+${digit}`,
        tableHeaders: ['Iteration', 'n (after /10)', 'digit (n % 10)', 'rev (rev * 10 + digit)'],
        tableRow: [`Round ${iter}b`, String(n), String(digit), `${prevRev}×10+${digit} = ${rev}`],
      },
      story: {
        heading: 'Story Lens: Elevator Queue Reversal',
        leftTitle: 'Remaining Queue',
        leftTiles:
          remAfterDigits.length > 0
            ? remAfterDigits.map((d) => ({ value: `P${d}` }))
            : [{ value: 'Empty', empty: true }],
        arrow: '→',
        rightTitle: 'Inside Lift (everyone slid back ×10)',
        rightTiles: liftedPeople.map((p, idx) => ({
          value: p,
          active: idx === liftedPeople.length - 1,
          highlight: idx === liftedPeople.length - 1 ? 'accent' : 'none',
        })),
        narration: `Everyone inside slides one spot deeper (×10) so P${digit} steps in front. Current lift order: [${liftedPeople.join(' ')}].`,
      },
      science: {
        heading: "Science Lens (Biology): Reading a DNA Strand 3' → 5'",
        leftTitle: "Remaining Template",
        leftTiles:
          remAfterDigits.length > 0
            ? remAfterDigits.map((d, i) => ({ value: d, sub: baseLabelForDigit(d, i) }))
            : [{ value: 'Done', sub: "5' end", empty: true }],
        arrow: '⇒',
        rightTitle: 'Synthesized Reverse Strand',
        rightTiles: synthBases.map((b, idx) => ({
          value: b.value,
          sub: b.sub,
          active: idx === synthBases.length - 1,
          highlight: idx === synthBases.length - 1 ? 'cool' : 'none',
        })),
        narration: `The enzyme attaches [${digit} ${baseSub}] onto the growing reverse strand. Synthesized sequence is now ${rev}.`,
      },
    });

    iter++;
  }

  // Final result step
  const palText = startNum === rev ? `${startNum} == ${rev} → Palindrome!` : `${startNum} != ${rev} → Not a palindrome`;
  steps.push({
    title: isPalindromeCheck ? `Compare: ${palText}` : `Done: Reversed number = ${rev}`,
    codeSnippet: isPalindromeCheck
      ? `if (original == rev) printf("Palindrome");`
      : `printf("%d\\n", rev);  // prints ${rev}`,
    why: isPalindromeCheck
      ? 'We compare the saved original value with the built reverse to confirm whether it reads the same both ways.'
      : 'Once n reaches 0, every digit has moved in reverse order into rev, so we print rev.',
    number: {
      leftTitle: `Original n (${startNum})`,
      leftTiles: origDigits.map((d) => ({ value: d })),
      rightTitle: `Final rev (${rev})`,
      rightTiles: placeTiles(rev, '0', false).map((t) => ({ ...t, active: true, highlight: 'accent' })),
      arrow: isPalindromeCheck ? (startNum === rev ? '==' : '!=') : '⇒',
      tableHeaders: ['Iteration', 'n (after /10)', 'digit (n % 10)', 'rev (rev * 10 + digit)'],
      tableRow: ['Final', '0', '-', isPalindromeCheck ? `${rev} (${startNum === rev ? 'Match' : 'No match'})` : String(rev)],
    },
    story: {
      heading: 'Story Lens: Elevator Queue Reversal',
      leftTitle: 'Original Queue',
      leftTiles: origDigits.map((d) => ({ value: `P${d}` })),
      arrow: '→',
      rightTitle: 'Final Lift Order',
      rightTiles: liftedPeople.map((p) => ({ value: p, active: true, highlight: 'accent' })),
      narration: isPalindromeCheck
        ? `Comparing original line [${origDigits.join('')}] with reversed lift [${rev}]: ${startNum === rev ? 'same exact order!' : 'different order!'}`
        : `All ${origDigits.length} people have boarded! The waiting line [${origDigits.join(', ')}] is now completely reversed to [${rev}].`,
    },
    science: {
      heading: "Science Lens (Biology): Reading a DNA Strand 3' → 5'",
      leftTitle: "Original 5' → 3' Strand",
      leftTiles: origDigits.map((d, i) => ({ value: d, sub: baseLabelForDigit(d, i) })),
      arrow: '⇒',
      rightTitle: 'Complete Reverse Strand',
      rightTiles: synthBases.map((b) => ({ value: b.value, sub: b.sub, active: true, highlight: 'cool' })),
      narration: isPalindromeCheck
        ? `Sequence symmetry check: ${startNum === rev ? 'this sequence is a biological palindrome!' : 'the reverse strand differs from the original.'}`
        : `DNA synthesis stops at the 5' end! The reversed sequence ${rev} is ready.`,
    },
  });

  return steps;
}

// ── 2. Sum / Count / Armstrong Digits ──
function buildDigitAccumWalkthrough(question: Question, inputValues: Record<string, string>): WalkthroughStep[] {
  const startNum = Math.max(0, Math.trunc(getNum(inputValues, question, 0, question.id === 'lp-14' ? 153 : 1234)));
  const isCount = question.id === 'lp-10' || /count digit/i.test(question.shortTitle);
  const isArmstrong = question.id === 'lp-14' || /armstrong/i.test(question.shortTitle);
  const origDigits = digitsOf(startNum);
  const power = origDigits.length;

  let n = startNum;
  let acc = 0;
  const processed: string[] = [];

  const steps: WalkthroughStep[] = [
    {
      title: `Start: n = ${startNum}, ${isCount ? 'count' : 'sum'} = 0`,
      codeSnippet: `int n = ${startNum}, ${isCount ? 'count' : 'sum'} = 0;`,
      why: 'Initialize the accumulator at 0 before inspecting digits one by one from right to left.',
      number: {
        leftTitle: `Remaining n (${n})`,
        leftTiles: origDigits.map((d) => ({ value: d })),
        rightTitle: isCount ? 'Digit Count (0)' : isArmstrong ? 'Power Sum (0)' : 'Running Sum (0)',
        rightTiles: [{ value: '0', empty: true }],
        arrow: '→',
        tableHeaders: ['Step', 'n', 'digit', isCount ? 'count' : isArmstrong ? `sum (+d^${power})` : 'sum (+d)'],
        tableRow: ['Start', String(startNum), '-', '0'],
      },
      story: {
        heading: 'Story Lens: Unpacking a Coin Jar',
        leftTitle: 'Coins inside jar',
        leftTiles: origDigits.map((d) => ({ value: `${d}¢` })),
        arrow: '→',
        rightTitle: isCount ? 'Tallied Coins' : 'Total Tray',
        rightTiles: [{ value: 'Empty', empty: true }],
        narration: `You have a jar holding coins labeled [${origDigits.join(', ')}]. Start your ${isCount ? 'counter' : 'total tray'} at 0.`,
      },
      science: {
        heading: 'Science Lens (Chemistry): Atomic Sample Analyzer',
        leftTitle: 'Unscanned Sample',
        leftTiles: origDigits.map((d) => ({ value: d, sub: isArmstrong ? `^${power}` : 'unit' })),
        arrow: '⇒',
        rightTitle: 'Digital Scale Readout',
        rightTiles: [{ value: '0', sub: isCount ? 'atoms' : 'mass', empty: true }],
        narration: `Each digit acts like a particle in a sample. The lab analyzer begins tared at 0 before measuring particles one by one.`,
      },
    },
  ];

  let iter = 1;
  while (n > 0 && iter <= 6) {
    const d = n % 10;
    const prevN = n;
    const delta = isCount ? 1 : isArmstrong ? Math.pow(d, power) : d;
    acc += delta;
    n = Math.floor(n / 10);
    processed.push(isCount ? '+1' : isArmstrong ? `${d}^${power}=${delta}` : `+${d}`);
    const rem = n > 0 ? digitsOf(n) : [];

    steps.push({
      title: `Round ${iter}: digit ${d} → ${isCount ? 'count' : 'sum'} = ${acc}`,
      codeSnippet: isCount
        ? `count++;  n = n / 10;`
        : isArmstrong
        ? `sum += pow(${d}, ${power});  n = n / 10;`
        : `sum += n % 10;  n = n / 10;`,
      why: isCount
        ? `Removing the last digit (${d}) proves one more digit existed, so count increases by 1.`
        : isArmstrong
        ? `Raise digit ${d} to power ${power} (= ${delta}) and add it to the running sum.`
        : `Extract ${d} using % 10, add it to sum, and discard it with integer division / 10.`,
      number: {
        leftTitle: `Remaining n (${n})`,
        leftTiles: rem.length > 0 ? rem.map((x) => ({ value: x })) : [{ value: '0', empty: true }],
        rightTitle: isCount ? `Digit Count (${acc})` : `Running Sum (${acc})`,
        rightTiles: [{ value: String(acc), sub: processed.join(' '), active: true, highlight: 'accent' }],
        arrow: isCount ? '+1' : `+${delta}`,
        tableHeaders: ['Step', 'n', 'digit', isCount ? 'count' : isArmstrong ? `sum (+d^${power})` : 'sum (+d)'],
        tableRow: [`Round ${iter}`, `${prevN} → ${n}`, String(d), String(acc)],
      },
      story: {
        heading: 'Story Lens: Unpacking a Coin Jar',
        leftTitle: 'Still in jar',
        leftTiles: rem.length > 0 ? rem.map((x) => ({ value: `${x}¢` })) : [{ value: 'Empty', empty: true }],
        arrow: `${d}¢ →`,
        rightTitle: isCount ? 'Counted Tray' : 'Total Tray',
        rightTiles: processed.map((p, idx) => ({ value: p, active: idx === processed.length - 1, highlight: idx === processed.length - 1 ? 'warm' : 'none' })),
        narration: isCount
          ? `Pull out the ${d}¢ coin and notch the tally counter up to ${acc}.`
          : `Drop ${delta} into the tray so your running total climbs to ${acc}.`,
      },
      science: {
        heading: 'Science Lens (Chemistry): Atomic Sample Analyzer',
        leftTitle: 'Remaining Sample',
        leftTiles: rem.length > 0 ? rem.map((x) => ({ value: x, sub: 'unit' })) : [{ value: 'Done', empty: true }],
        arrow: '⇒',
        rightTitle: 'Digital Scale Readout',
        rightTiles: [{ value: String(acc), sub: isCount ? 'atoms' : 'total mass', active: true, highlight: 'cool' }],
        narration: `Particle ${d} is scanned and logged; the detector reading updates to ${acc}.`,
      },
    });
    iter++;
  }

  return steps;
}

// ── 3. Swap Two Numbers ──
function buildSwapWalkthrough(question: Question, inputValues: Record<string, string>): WalkthroughStep[] {
  const a0 = getNum(inputValues, question, 0, 10);
  const b0 = getNum(inputValues, question, 1, 25);

  return [
    {
      title: `Start: a = ${a0}, b = ${b0}`,
      codeSnippet: `int a = ${a0}, b = ${b0}, temp;`,
      why: 'We prepare an extra temporary slot (temp) so neither original value gets overwritten.',
      number: {
        leftTitle: 'Initial Boxes',
        leftTiles: [{ value: String(a0), sub: 'a' }, { value: String(b0), sub: 'b' }],
        rightTitle: 'Spare Slot',
        rightTiles: [{ value: '—', sub: 'temp', empty: true }],
        arrow: '→',
        tableHeaders: ['Step', 'a', 'b', 'temp'],
        tableRow: ['Start', String(a0), String(b0), '-'],
      },
      story: {
        heading: 'Story Lens: Orange & Apple Juice Glasses',
        leftTitle: 'Full Glasses',
        leftTiles: [{ value: `${a0}`, sub: 'Glass A' }, { value: `${b0}`, sub: 'Glass B' }],
        arrow: '→',
        rightTitle: 'Empty Glass',
        rightTiles: [{ value: 'Empty', sub: 'Spare', empty: true }],
        narration: `Glass A holds ${a0} and Glass B holds ${b0}. To swap them without spilling or mixing, you need one empty glass!`,
      },
      science: {
        heading: 'Science Lens (Chemistry): Buffer Flask Transfer',
        leftTitle: 'Reagent Beakers',
        leftTiles: [{ value: `${a0}`, sub: 'Beaker A' }, { value: `${b0}`, sub: 'Beaker B' }],
        arrow: '⇒',
        rightTitle: 'Buffer Flask',
        rightTiles: [{ value: 'Empty', sub: 'Flask T', empty: true }],
        narration: 'Two pure solutions cannot be poured into each other directly. A clean buffer flask preserves sample A safely.',
      },
    },
    {
      title: `Step 1: Save a into temp (${a0})`,
      codeSnippet: `temp = a;  // temp = ${a0}`,
      why: 'Copying a into temp creates a backup before we overwrite a with b.',
      number: {
        leftTitle: 'Variables',
        leftTiles: [{ value: String(a0), sub: 'a', active: true }, { value: String(b0), sub: 'b' }],
        rightTitle: 'Backed Up',
        rightTiles: [{ value: String(a0), sub: 'temp', active: true, highlight: 'warm' }],
        arrow: '→',
        tableHeaders: ['Step', 'a', 'b', 'temp'],
        tableRow: ['temp = a', String(a0), String(b0), String(a0)],
      },
      story: {
        heading: 'Story Lens: Orange & Apple Juice Glasses',
        leftTitle: 'Glasses',
        leftTiles: [{ value: 'Empty', sub: 'Glass A', empty: true }, { value: `${b0}`, sub: 'Glass B' }],
        arrow: 'A →',
        rightTitle: 'Spare Glass',
        rightTiles: [{ value: `${a0}`, sub: 'Spare', active: true, highlight: 'warm' }],
        narration: `Pour Glass A (${a0}) into the spare glass. Now Glass A is safe to refill!`,
      },
      science: {
        heading: 'Science Lens (Chemistry): Buffer Flask Transfer',
        leftTitle: 'Beakers',
        leftTiles: [{ value: 'Empty', sub: 'Beaker A', empty: true }, { value: `${b0}`, sub: 'Beaker B' }],
        arrow: 'A ⇒',
        rightTitle: 'Buffer Flask',
        rightTiles: [{ value: `${a0}`, sub: 'Flask T', active: true, highlight: 'cool' }],
        narration: `Solution A (${a0}) is pipetted into Buffer Flask T so Beaker A is free.`,
      },
    },
    {
      title: `Step 2: Move b (${b0}) into a`,
      codeSnippet: `a = b;  // a = ${b0}`,
      why: 'Now that a is safely backed up in temp, b moves directly into a.',
      number: {
        leftTitle: 'Variables',
        leftTiles: [{ value: String(b0), sub: 'a', active: true, highlight: 'accent' }, { value: String(b0), sub: 'b' }],
        rightTitle: 'Saved Backup',
        rightTiles: [{ value: String(a0), sub: 'temp' }],
        arrow: '←',
        tableHeaders: ['Step', 'a', 'b', 'temp'],
        tableRow: ['a = b', String(b0), String(b0), String(a0)],
      },
      story: {
        heading: 'Story Lens: Orange & Apple Juice Glasses',
        leftTitle: 'Glasses',
        leftTiles: [{ value: `${b0}`, sub: 'Glass A', active: true, highlight: 'accent' }, { value: 'Empty', sub: 'Glass B', empty: true }],
        arrow: 'B → A',
        rightTitle: 'Spare Glass',
        rightTiles: [{ value: `${a0}`, sub: 'Spare' }],
        narration: `Pour Glass B (${b0}) into the open Glass A. Glass B is now ready!`,
      },
      science: {
        heading: 'Science Lens (Chemistry): Buffer Flask Transfer',
        leftTitle: 'Beakers',
        leftTiles: [{ value: `${b0}`, sub: 'Beaker A', active: true, highlight: 'cool' }, { value: 'Empty', sub: 'Beaker B', empty: true }],
        arrow: 'B ⇒ A',
        rightTitle: 'Buffer Flask',
        rightTiles: [{ value: `${a0}`, sub: 'Flask T' }],
        narration: `Solution B (${b0}) transfers cleanly into Beaker A, vacating Beaker B.`,
      },
    },
    {
      title: `Step 3: Restore temp (${a0}) into b`,
      codeSnippet: `b = temp;  // b = ${a0}`,
      why: 'Restoring temp finishes the swap: a holds the old b, and b holds the old a!',
      number: {
        leftTitle: 'Final Values',
        leftTiles: [{ value: String(b0), sub: 'a', active: true, highlight: 'accent' }, { value: String(a0), sub: 'b', active: true, highlight: 'accent' }],
        rightTitle: 'Swap Complete',
        rightTiles: [{ value: String(a0), sub: 'temp', empty: true }],
        arrow: '✓',
        tableHeaders: ['Step', 'a', 'b', 'temp'],
        tableRow: ['b = temp', String(b0), String(a0), String(a0)],
      },
      story: {
        heading: 'Story Lens: Orange & Apple Juice Glasses',
        leftTitle: 'Swapped Glasses',
        leftTiles: [{ value: `${b0}`, sub: 'Glass A', active: true, highlight: 'accent' }, { value: `${a0}`, sub: 'Glass B', active: true, highlight: 'accent' }],
        arrow: '✓',
        rightTitle: 'Spare Glass',
        rightTiles: [{ value: 'Empty', sub: 'Spare', empty: true }],
        narration: `Pour the spare glass (${a0}) into Glass B. Both drinks swapped cleanly!`,
      },
      science: {
        heading: 'Science Lens (Chemistry): Buffer Flask Transfer',
        leftTitle: 'Final Beakers',
        leftTiles: [{ value: `${b0}`, sub: 'Beaker A', active: true, highlight: 'cool' }, { value: `${a0}`, sub: 'Beaker B', active: true, highlight: 'cool' }],
        arrow: '✓',
        rightTitle: 'Buffer Flask',
        rightTiles: [{ value: 'Empty', sub: 'Flask T', empty: true }],
        narration: `Solution A (${a0}) returns from Flask T into Beaker B. Equilibrium transfer complete.`,
      },
    },
  ];
}

// ── 4. Market Expenditure & Balance (lp-6) ──
function buildMarketWalkthrough(question: Question, inputValues: Record<string, string>): WalkthroughStep[] {
  const wallet = 1000;
  const s1 = getNum(inputValues, question, 0, 250);
  const s2 = getNum(inputValues, question, 1, 150);
  const s3 = getNum(inputValues, question, 2, 110);
  const shops = [
    { name: 'Shop A', item: 'Vegetables', cost: s1 },
    { name: 'Shop B', item: 'Fruits', cost: s2 },
    { name: 'Shop C', item: 'Snacks', cost: s3 },
  ];

  let spent = 0;
  const steps: WalkthroughStep[] = [
    {
      title: `Start: wallet = Rs.${wallet}, total = 0`,
      codeSnippet: `int wallet = ${wallet}, total = 0;`,
      why: 'Start with a full budget of Rs.1000 and 0 spent so each purchase adds cleanly.',
      number: {
        leftTitle: 'Planned Purchases',
        leftTiles: shops.map((s) => ({ value: `₹${s.cost}`, sub: s.name })),
        rightTitle: 'Spent / Balance',
        rightTiles: [{ value: '₹0', sub: 'spent' }, { value: `₹${wallet}`, sub: 'left', active: true }],
        arrow: '→',
        tableHeaders: ['Shop', 'Cost', 'Total Spent', 'Balance Left'],
        tableRow: ['Start', '-', '0', String(wallet)],
      },
      story: {
        heading: 'Story Lens: Market Wallet Trip',
        leftTitle: '3 Shops Ahead',
        leftTiles: shops.map((s) => ({ value: s.name, sub: s.item })),
        arrow: '→',
        rightTitle: 'Wallet Cash',
        rightTiles: [{ value: `₹${wallet}`, sub: 'in hand', active: true }],
        narration: `You walk into the market with ₹${wallet}. Three stops await: vegetables, fruits, and snacks.`,
      },
      science: {
        heading: 'Science Lens (Physics): Energy Budget Conservation',
        leftTitle: '3 Loads / Resistors',
        leftTiles: shops.map((s) => ({ value: `${s.cost} J`, sub: s.name })),
        arrow: '⇒',
        rightTitle: 'Stored Battery Energy',
        rightTiles: [{ value: `${wallet} J`, sub: 'remaining', active: true, highlight: 'cool' }],
        narration: `Total energy stays conserved at ${wallet} J: Stored Energy = Initial − Work Done across the 3 loads.`,
      },
    },
  ];

  shops.forEach((shop, idx) => {
    spent += shop.cost;
    const left = wallet - spent;
    steps.push({
      title: `Visit ${shop.name}: pay ₹${shop.cost} (${shop.item})`,
      codeSnippet: `total += cost[${idx}];  // total = ${spent}`,
      why: `Each loop pass reads one shop cost and adds it to total so we can subtract from ₹${wallet} at the end.`,
      number: {
        leftTitle: 'Shop Stops',
        leftTiles: shops.map((s, i) => ({
          value: `₹${s.cost}`,
          sub: s.name,
          active: i === idx,
          highlight: i === idx ? 'warm' : 'none',
          empty: i < idx,
        })),
        rightTitle: 'Running Totals',
        rightTiles: [
          { value: `₹${spent}`, sub: 'spent', active: true, highlight: 'accent' },
          { value: `₹${left}`, sub: 'balance' },
        ],
        arrow: `+₹${shop.cost}`,
        tableHeaders: ['Shop', 'Cost', 'Total Spent', 'Balance Left'],
        tableRow: [shop.name, String(shop.cost), String(spent), String(left)],
      },
      story: {
        heading: 'Story Lens: Market Wallet Trip',
        leftTitle: 'Current Stop',
        leftTiles: shops.map((s, i) => ({ value: s.name, sub: i <= idx ? 'paid' : 'next', active: i === idx })),
        arrow: '→',
        rightTitle: 'Wallet Remaining',
        rightTiles: [{ value: `₹${left}`, sub: `spent ₹${spent}`, active: true, highlight: 'accent' }],
        narration: `At ${shop.name} (${shop.item}), you hand over ₹${shop.cost}. Total spent is now ₹${spent}, leaving ₹${left} in your wallet.`,
      },
      science: {
        heading: 'Science Lens (Physics): Energy Budget Conservation',
        leftTitle: 'Circuit Loads',
        leftTiles: shops.map((s, i) => ({ value: `${s.cost} J`, sub: i <= idx ? 'used' : 'queued', active: i === idx })),
        arrow: '⇒',
        rightTitle: 'Battery Level',
        rightTiles: [{ value: `${left} J`, sub: `${spent} J used`, active: true, highlight: 'cool' }],
        narration: `Load ${idx + 1} consumes ${shop.cost} J. Cumulative work = ${spent} J; remaining stored energy = ${left} J.`,
      },
    });
  });

  return steps;
}

// ── 5. Decision / Conditional Problems ──
function buildDecisionWalkthrough(question: Question, inputValues: Record<string, string>): WalkthroughStep[] {
  const inputs = question.sampleInputs.map((inp) => ({
    name: inp.name,
    val: inputValues[inp.name] ?? inp.defaultValue,
  }));
  const decNode = question.flowchart.nodes.find((n) => n.shape === 'decision');
  const condition = decNode?.label || 'condition holds?';
  const outLine = (question.sampleOutput || 'Result').split('\n')[0];

  const yesBranch = question.flowchart.edges.find((e) => e.branch === 'yes');
  const noBranch = question.flowchart.edges.find((e) => e.branch === 'no');
  const yesNode = yesBranch ? question.flowchart.nodes.find((n) => n.id === yesBranch.to) : null;
  const noNode = noBranch ? question.flowchart.nodes.find((n) => n.id === noBranch.to) : null;

  const isTrue = !/not|odd|fail|no|false/i.test(outLine);

  return [
    {
      title: `Read input${inputs.length > 1 ? 's' : ''}: ${inputs.map((x) => `${x.name} = ${x.val}`).join(', ') || 'input'}`,
      codeSnippet: inputs.length > 0 ? `scanf(..., ${inputs.map((x) => `&${x.name}`).join(', ')});` : 'scanf("%d", &n);',
      why: 'A decision gate needs concrete values loaded in memory before it can test True or False.',
      number: {
        leftTitle: 'Loaded Inputs',
        leftTiles: inputs.length > 0 ? inputs.map((x) => ({ value: x.val, sub: x.name, active: true })) : [{ value: 'n', sub: 'input' }],
        rightTitle: 'Decision Gate',
        rightTiles: [{ value: '?', sub: condition, empty: true }],
        arrow: '→',
        tableHeaders: ['Step', 'Input', 'Condition', 'Result'],
        tableRow: ['Read', inputs.map((x) => `${x.name}=${x.val}`).join(', ') || '-', 'pending', '-'],
      },
      story: {
        heading: 'Story Lens: Security Checkpoint Gate',
        leftTitle: 'Visitor Arrives',
        leftTiles: inputs.length > 0 ? inputs.map((x) => ({ value: x.val, sub: x.name })) : [{ value: 'Visitor' }],
        arrow: '→',
        rightTitle: 'Checkpoint Rule',
        rightTiles: [{ value: 'Check', sub: condition, empty: true }],
        narration: `Imagine walking up to a security guard with your ticket (${inputs.map((x) => `${x.name}=${x.val}`).join(', ') || 'value'}). The guard checks: "${condition}".`,
      },
      science: {
        heading: 'Science Lens (Physics): Threshold Relay Switch',
        leftTitle: 'Sensor Signal',
        leftTiles: inputs.length > 0 ? inputs.map((x) => ({ value: x.val, sub: `${x.name} in` })) : [{ value: 'V_in' }],
        arrow: '⇒',
        rightTitle: 'Relay Comparator',
        rightTiles: [{ value: 'Wait', sub: condition, empty: true }],
        narration: `An electrical relay reads incoming signal voltage and compares it against the threshold rule (${condition}).`,
      },
    },
    {
      title: `Test condition: ${condition} → ${isTrue ? 'True' : 'False'}`,
      codeSnippet: `if (${condition.replace(/\?$/, '').trim()})`,
      why: 'In C, any non-zero comparison result means True (Yes path), while 0 means False (No path).',
      number: {
        leftTitle: 'Evaluated Rule',
        leftTiles: [{ value: condition, active: true, highlight: isTrue ? 'accent' : 'warm' }],
        rightTitle: 'Branches',
        rightTiles: [
          { value: 'Yes', sub: yesNode?.label || 'True', active: isTrue, highlight: isTrue ? 'accent' : 'none' },
          { value: 'No', sub: noNode?.label || 'False', active: !isTrue, highlight: !isTrue ? 'warm' : 'none' },
        ],
        arrow: isTrue ? 'Yes →' : 'No →',
        tableHeaders: ['Step', 'Input', 'Condition', 'Result'],
        tableRow: ['Branch', inputs.map((x) => `${x.name}=${x.val}`).join(', ') || '-', isTrue ? 'True (1)' : 'False (0)', isTrue ? 'Yes path' : 'No path'],
      },
      story: {
        heading: 'Story Lens: Security Checkpoint Gate',
        leftTitle: 'Guard Verdict',
        leftTiles: [{ value: isTrue ? 'Pass ✓' : 'Redirect ✕', active: true, highlight: isTrue ? 'accent' : 'warm' }],
        arrow: '→',
        rightTitle: 'Open Door',
        rightTiles: [{ value: isTrue ? (yesNode?.label || 'Yes Door') : (noNode?.label || 'No Door'), active: true }],
        narration: `The guard checks "${condition}". Answer is ${isTrue ? 'YES, so the main door opens!' : 'NO, so you take the alternate lane!'}`,
      },
      science: {
        heading: 'Science Lens (Physics): Threshold Relay Switch',
        leftTitle: 'Comparator Output',
        leftTiles: [{ value: isTrue ? '1 (HIGH)' : '0 (LOW)', active: true, highlight: 'cool' }],
        arrow: '⇒',
        rightTitle: 'Active Circuit Path',
        rightTiles: [{ value: isTrue ? 'Path A Closed' : 'Path B Closed', sub: outLine, active: true, highlight: 'cool' }],
        narration: `Because the comparator outputs ${isTrue ? 'HIGH (1)' : 'LOW (0)'}, the magnetic coil routes current down only one branch.`,
      },
    },
    {
      title: `Output: ${outLine}`,
      codeSnippet: `printf("${outLine}\\n");`,
      why: 'Only the chosen branch runs its output statement; the skipped branch is never executed.',
      number: {
        leftTitle: 'Chosen Path',
        leftTiles: [{ value: isTrue ? 'True (1)' : 'False (0)', active: true }],
        rightTitle: 'Printed Output',
        rightTiles: [{ value: outLine, active: true, highlight: 'accent' }],
        arrow: '⇒',
        tableHeaders: ['Step', 'Input', 'Condition', 'Result'],
        tableRow: ['Output', inputs.map((x) => `${x.name}=${x.val}`).join(', ') || '-', isTrue ? 'True' : 'False', outLine],
      },
      story: {
        heading: 'Story Lens: Security Checkpoint Gate',
        leftTitle: 'Gate Result',
        leftTiles: [{ value: isTrue ? 'Yes Lane' : 'No Lane', active: true }],
        arrow: '→',
        rightTitle: 'Sign Displayed',
        rightTiles: [{ value: outLine, active: true, highlight: 'accent' }],
        narration: `The checkpoint sign lights up with "${outLine}" and the check finishes.`,
      },
      science: {
        heading: 'Science Lens (Physics): Threshold Relay Switch',
        leftTitle: 'Switch State',
        leftTiles: [{ value: isTrue ? 'ON' : 'OFF', active: true }],
        arrow: '⇒',
        rightTitle: 'Indicator LED',
        rightTiles: [{ value: outLine, active: true, highlight: 'cool' }],
        narration: `The energized branch triggers the readout "${outLine}" while the other branch remains at zero current.`,
      },
    },
  ];
}

// ── 6. Universal Fallback (Loops, Math Formulas, Bitwise, Operators, Custom PDFs) ──
function buildUniversalWalkthrough(question: Question, inputValues: Record<string, string>): WalkthroughStep[] {
  const inputs = question.sampleInputs.map((inp) => ({
    name: inp.name,
    val: inputValues[inp.name] ?? inp.defaultValue,
  }));
  const isBitwise = /bitwise|binary|xor|<<|>>|~\d/i.test(`${question.shortTitle} ${question.prompt}`);
  const isLoop = question.chapterId === 'looping' || /loop|for |while|pattern|factorial|fibonacci|prime/i.test(question.shortTitle);
  const outLine = (question.sampleOutput || 'Done').split('\n')[0];
  const algoLines = (question.lenses.algorithmic || question.summary)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const cLines = (question.solutionC || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && l !== '{' && l !== '}');

  const n0 = Math.trunc(getNum(inputValues, question, 0, 5));
  const bits = (n0 & 0xff).toString(2).padStart(8, '0').split('');

  const midAction = algoLines[Math.min(1, algoLines.length - 1)] || question.summary;
  const codeHint = (idx: number) => cLines[idx] || (idx === 0 ? 'int main()' : idx === 1 ? '// process logic' : `printf("${outLine}");`);

  return [
    {
      title: `Step 1 — Setup: ${inputs.length > 0 ? inputs.map((x) => `${x.name} = ${x.val}`).join(', ') : question.shortTitle}`,
      codeSnippet: codeHint(0),
      why: 'Before any computation runs, the program collects its input values and prepares starting variables.',
      number: {
        leftTitle: isBitwise ? `Binary of ${n0}` : 'Inputs Ready',
        leftTiles: isBitwise
          ? bits.map((b, i) => ({ value: b, sub: `2^${7 - i}`, active: b === '1', highlight: b === '1' ? 'accent' : 'none' }))
          : inputs.length > 0
          ? inputs.map((x) => ({ value: x.val, sub: x.name, active: true }))
          : [{ value: 'start', sub: 'ready' }],
        rightTitle: 'Target Output',
        rightTiles: [{ value: '?', sub: 'computing', empty: true }],
        arrow: '→',
        tableHeaders: ['Stage', 'Input', 'Operation', 'Value'],
        tableRow: ['Setup', inputs.map((x) => `${x.name}=${x.val}`).join(', ') || 'start', 'load', 'ready'],
      },
      story: {
        heading: isLoop
          ? 'Story Lens: Step-by-Step Counter Track'
          : isBitwise
          ? 'Story Lens: Row of Light Switches'
          : 'Story Lens: Kitchen Recipe Prep',
        leftTitle: isBitwise ? 'Switch Panel' : 'Starting Ingredients',
        leftTiles:
          inputs.length > 0
            ? inputs.map((x) => ({ value: x.val, sub: x.name }))
            : [{ value: 'Start', sub: 'setup' }],
        arrow: '→',
        rightTitle: 'Workspace',
        rightTiles: [{ value: 'Empty', empty: true }],
        narration: question.lenses.intuitive.split(/(?<=[.!?])\s+/)[0] || question.summary,
      },
      science: {
        heading: isBitwise
          ? 'Science Lens (Physics): Digital Voltage Pulses (0V / 5V)'
          : isLoop
          ? 'Science Lens (Physics): Discrete Time-Step Simulation'
          : 'Science Lens (Physics): Lab Sensor Calibration',
        leftTitle: isBitwise ? '8-Bit Signal Lines' : 'Raw Input Signal',
        leftTiles: isBitwise
          ? bits.map((b) => ({ value: b === '1' ? '5V' : '0V', sub: `bit ${b}`, active: b === '1', highlight: b === '1' ? 'cool' : 'none' }))
          : inputs.length > 0
          ? inputs.map((x) => ({ value: x.val, sub: `${x.name} raw` }))
          : [{ value: 'S0', sub: 'initial' }],
        arrow: '⇒',
        rightTitle: 'Instrument Output',
        rightTiles: [{ value: '0', sub: 'baseline', empty: true }],
        narration: `The system initializes at baseline with ${inputs.length > 0 ? inputs.map((x) => `${x.name} = ${x.val}`).join(' and ') : 'starting parameters'} loaded into the apparatus.`,
      },
    },
    {
      title: `Step 2 — Transform: ${midAction.slice(0, 48)}${midAction.length > 48 ? '…' : ''}`,
      codeSnippet: codeHint(Math.min(1, cLines.length - 1)),
      why: 'This is the core rule converting raw inputs into the answer requested by the problem.',
      number: {
        leftTitle: 'Before Rule',
        leftTiles: inputs.length > 0 ? inputs.map((x) => ({ value: x.val, sub: x.name })) : [{ value: 'data' }],
        rightTitle: 'Rule Applied',
        rightTiles: [{ value: midAction.slice(0, 18), sub: 'process', active: true, highlight: 'warm' }],
        arrow: '→',
        tableHeaders: ['Stage', 'Input', 'Operation', 'Value'],
        tableRow: ['Transform', inputs.map((x) => x.val).join(', ') || '-', midAction.slice(0, 26), 'active'],
      },
      story: {
        heading: isLoop
          ? 'Story Lens: Step-by-Step Counter Track'
          : isBitwise
          ? 'Story Lens: Row of Light Switches'
          : 'Story Lens: Kitchen Recipe Prep',
        leftTitle: 'In Progress',
        leftTiles: [{ value: 'Rule', sub: 'active', active: true, highlight: 'warm' }],
        arrow: '→',
        rightTitle: 'Updated State',
        rightTiles: [{ value: outLine.slice(0, 14), sub: 'forming', active: true }],
        narration: question.lenses.intuitive,
      },
      science: {
        heading: isBitwise
          ? 'Science Lens (Physics): Digital Voltage Pulses (0V / 5V)'
          : isLoop
          ? 'Science Lens (Physics): Discrete Time-Step Simulation'
          : 'Science Lens (Physics): Lab Sensor Calibration',
        leftTitle: 'Processing Law',
        leftTiles: [{ value: 'Transform', sub: midAction.slice(0, 20), active: true, highlight: 'cool' }],
        arrow: '⇒',
        rightTitle: 'Intermediate State',
        rightTiles: [{ value: 'Computing', sub: 'calibrated', active: true }],
        narration: `Applying the rule transforms the raw input signal systematically toward the final equilibrium value.`,
      },
    },
    {
      title: `Step 3 — Result: ${outLine}`,
      codeSnippet: `printf("${outLine}\\n");`,
      why: 'Once the calculation finishes, we display the exact computed output cleanly to the user.',
      number: {
        leftTitle: 'Processed',
        leftTiles: inputs.length > 0 ? inputs.map((x) => ({ value: x.val, sub: x.name })) : [{ value: 'done' }],
        rightTitle: 'Final Output',
        rightTiles: [{ value: outLine, active: true, highlight: 'accent' }],
        arrow: '⇒',
        tableHeaders: ['Stage', 'Input', 'Operation', 'Value'],
        tableRow: ['Output', inputs.map((x) => x.val).join(', ') || '-', 'printf', outLine],
      },
      story: {
        heading: isLoop
          ? 'Story Lens: Step-by-Step Counter Track'
          : isBitwise
          ? 'Story Lens: Row of Light Switches'
          : 'Story Lens: Kitchen Recipe Prep',
        leftTitle: 'Completed',
        leftTiles: [{ value: 'All steps', sub: 'done' }],
        arrow: '→',
        rightTitle: 'Final Result',
        rightTiles: [{ value: outLine, active: true, highlight: 'accent' }],
        narration: `Everything finishes cleanly and presents "${outLine}" as the final answer!`,
      },
      science: {
        heading: isBitwise
          ? 'Science Lens (Physics): Digital Voltage Pulses (0V / 5V)'
          : isLoop
          ? 'Science Lens (Physics): Discrete Time-Step Simulation'
          : 'Science Lens (Physics): Lab Sensor Calibration',
        leftTitle: 'Final Readout',
        leftTiles: [{ value: 'Stable', sub: 'output' }],
        arrow: '⇒',
        rightTitle: 'Measured Output',
        rightTiles: [{ value: outLine, active: true, highlight: 'cool' }],
        narration: `The apparatus reaches steady state and outputs "${outLine}".`,
      },
    },
  ];
}

export function buildWalkthroughSteps(
  question: Question,
  inputValues: Record<string, string>
): WalkthroughStep[] {
  if (question.id === 'lp-12' || question.id === 'lp-13' || /reverse|palindrome/i.test(question.shortTitle)) {
    return buildReverseWalkthrough(question, inputValues);
  }
  if (question.id === 'lp-10' || question.id === 'lp-11' || question.id === 'lp-14' || /count digit|sum of digit|armstrong/i.test(question.shortTitle)) {
    return buildDigitAccumWalkthrough(question, inputValues);
  }
  if (question.id === 'sm-16' || /swap/i.test(question.shortTitle)) {
    return buildSwapWalkthrough(question, inputValues);
  }
  if (question.id === 'lp-6' || /market expenditure/i.test(question.shortTitle)) {
    return buildMarketWalkthrough(question, inputValues);
  }
  if (question.chapterId === 'conditional' || /if|else|switch|eligible|leap|triangle|even or odd|positive|largest|smallest/i.test(question.shortTitle)) {
    return buildDecisionWalkthrough(question, inputValues);
  }
  return buildUniversalWalkthrough(question, inputValues);
}

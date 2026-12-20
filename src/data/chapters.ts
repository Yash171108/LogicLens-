import type { Chapter } from '../types.ts';

export const CHAPTERS: Chapter[] = [
  {
    id: 'getting-started',
    number: 1,
    title: 'Getting Started',
    shortDescription: 'Quick 3-lesson guide on using the animated 3-lens walkthrough, all Flowchart Builder options, and the C Code & Trace visualizer.',
    topics: ['Visual Walkthrough', 'Build Flowchart', 'Code & Trace'],
    estimatedTime: '15 min',
    includeFlowchart: true,
  },
  {
    id: 'simple-math',
    number: 2,
    title: 'Simple Math Logic',
    shortDescription: 'Build sequential input, arithmetic computation, formula translation, and swapping algorithms.',
    topics: ['Input / Output', 'Arithmetic', 'Geometry', 'Conversions', 'Variable Swap'],
    estimatedTime: '45 min',
    includeFlowchart: true,
  },
  {
    id: 'conditional',
    number: 3,
    title: 'Conditional Problems',
    shortDescription: 'Branch execution paths using equality checks, comparisons, divisibility, and multi-rule logic.',
    topics: ['If / Else', 'Comparisons', 'Modulus', 'Leap Year', 'Triangle Check'],
    estimatedTime: '50 min',
    includeFlowchart: true,
  },
  {
    id: 'looping',
    number: 4,
    title: 'Looping Problems',
    shortDescription: 'Automate repetition for series, digits, prime numbers, GCD/LCM, Fibonacci, and star patterns.',
    topics: ['For & While', 'Accumulators', 'Number Theory', 'Fibonacci', 'Patterns'],
    estimatedTime: '90 min',
    includeFlowchart: true,
  },
  {
    id: 'operators',
    number: 5,
    title: 'Operators & Expressions',
    shortDescription: 'Trace arithmetic, unary, relational, logical, assignment, ternary, bitwise, comma, sizeof, and precedence traps.',
    topics: ['Arithmetic & Unary', 'Bitwise', 'Ternary', 'Precedence', 'sizeof & Library'],
    estimatedTime: '75 min',
    includeFlowchart: false,
  },
  {
    id: 'combo-operators',
    number: 6,
    title: 'Combination of Operators',
    shortDescription: 'Decode multi-operator expressions combining increments, shifts, short-circuit logic, and evaluation order.',
    topics: ['Mixed Precedence', 'Comma Chains', 'Post vs Pre', 'Short-Circuit'],
    estimatedTime: '45 min',
    includeFlowchart: false,
  },
  {
    id: 'control-statements',
    number: 7,
    title: 'Control Statements',
    shortDescription: 'Master simple if, nested if-else, else-if ladders, switch-case, while, do-while, for, break, continue, and goto.',
    topics: ['Dangling Else', 'Switch Fallthrough', 'Loop Control', 'Nested Loops', 'break / continue / goto'],
    estimatedTime: '80 min',
    includeFlowchart: false,
  },
];

export const FLOWCHART_DEFAULT_IDS = new Set([
  'getting-started',
  'simple-math',
  'conditional',
  'looping',
]);

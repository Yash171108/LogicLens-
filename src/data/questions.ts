import type { Question } from '../types.ts';
import { GETTING_STARTED_QUESTIONS } from './questionsGettingStarted.ts';
import { LOOPING_QUESTIONS } from './questionsLooping.ts';
import { SIMPLE_MATH_AND_CONDITIONAL_QUESTIONS } from './questionsMathAndConditional.ts';
import { OPERATORS_AND_CONTROL_QUESTIONS } from './questionsOperatorsAndControl.ts';

export const SEED_QUESTIONS: Question[] = [
  ...GETTING_STARTED_QUESTIONS,
  ...SIMPLE_MATH_AND_CONDITIONAL_QUESTIONS,
  ...LOOPING_QUESTIONS,
  ...OPERATORS_AND_CONTROL_QUESTIONS,
];

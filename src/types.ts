export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export type NodeShape = 'start' | 'end' | 'io' | 'process' | 'decision';

export interface FlowchartNode {
  id: string;
  shape: NodeShape;
  label: string;
  x: number;
  y: number;
  note?: string;
}

export type EdgeBranch = 'default' | 'yes' | 'no';

export interface FlowchartEdge {
  id: string;
  from: string;
  to: string;
  branch?: EdgeBranch;
  label?: string;
}

export interface FlowchartGraph {
  nodes: FlowchartNode[];
  edges: FlowchartEdge[];
}

export interface ThreeLensExplanation {
  intuitive: string;
  algorithmic: string;
  codeMemory: string;
}

export interface TestCase {
  label: string;
  inputs: number[];
  inputSummary: string;
  expectedOutput: string;
}

export interface Question {
  id: string;
  chapterId: string;
  order: number;
  shortTitle: string;
  prompt: string;
  subtopic?: string;
  difficulty: Difficulty;
  points: number;
  summary: string;
  hints: string[];
  lenses: ThreeLensExplanation;
  sampleInputs: { name: string; label: string; defaultValue: string }[];
  sampleOutput: string;
  testCases: TestCase[];
  starterPython: string;
  solutionPython: string;
  solutionC: string;
  flowchart: FlowchartGraph;
  isCustom?: boolean;
  source?: string;
}

export interface Chapter {
  id: string;
  number: number;
  title: string;
  shortDescription: string;
  topics: string[];
  estimatedTime: string;
  includeFlowchart?: boolean;
  isCustom?: boolean;
}

export interface AuthUser {
  id: string;
  role: 'student' | 'admin';
  authProvider?: 'firebase' | 'credentials';
  name: string;
  rollNo?: string;
  email?: string;
  solvedIds: string[];
  bookmarkedIds: string[];
  completedTutorialSteps?: string[];
  savedCode: Record<string, string>;
  savedFlowcharts: Record<string, FlowchartGraph>;
  totalPoints: number;
}

export interface StudentRosterItem {
  id: string;
  name: string;
  rollNo: string;
  email?: string;
  solvedCount: number;
  solvedIds: string[];
  completedTutorialSteps: string[];
  totalPoints: number;
  lastActive: string;
}

export interface ExecutionFrame {
  step: number;
  line: number;
  prevLine: number | null;
  codeLine: string;
  event: 'line' | 'assign' | 'output' | 'condition' | 'loop' | 'error' | 'done';
  explanation: string;
  variables: {
    name: string;
    value: string;
    type: string;
    changed: boolean;
    isList?: boolean;
    listItems?: string[];
  }[];
  output: string[];
  conditionResult?: boolean;
  callStack: string[];
}

export interface ExtractedQuestionDraft {
  shortTitle: string;
  prompt: string;
  difficulty: Difficulty;
  chapterId: string;
  summary: string;
  hints: string[];
  lenses: ThreeLensExplanation;
  solutionPython: string;
  solutionC: string;
  sampleOutput: string;
  selected: boolean;
}

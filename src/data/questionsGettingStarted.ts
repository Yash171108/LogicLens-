import type { Question } from '../types.ts';
import { decisionFlow } from './flowchartBuilderHelper.ts';

export const GETTING_STARTED_QUESTIONS: Question[] = [
  {
    id: 'gs-1',
    chapterId: 'getting-started',
    order: 1,
    shortTitle: 'How to Use the Animated Flow',
    prompt:
      'Learn how the Visual Logic Walkthrough animates every problem step by step. Switch between the Number Lens, Story Lens, and Science Lens, use Play/Pause/Prev/Next/Scrubber/Speed controls, and edit Test Inputs to watch the logic update live.',
    subtopic: 'Orientation · Lesson 1',
    difficulty: 'Easy',
    points: 5,
    summary: 'Master the 3-lens Visual Logic Walkthrough, playback controls, and live test inputs.',
    hints: [
      'Click "Number Lens", "Story Lens", and "Science Lens" at the top right of the walkthrough card to see the exact same step explained three different ways.',
      'Use Play, Pause, Prev, Next, Replay, the timeline scrubber, and the Speed dropdown to move at your own pace.',
      'Change any number inside the Test Inputs box above the walkthrough to instantly recompute every step.',
    ],
    lenses: {
      intuitive:
        'Think of the Visual Logic Walkthrough like a slow-motion replay camera for problem solving. You can watch the same play from three camera angles: Number Lens (math tiles and trace table), Story Lens (real-life analogy), and Science Lens (biology, physics, or chemistry model).',
      algorithmic:
        '1. Open the "1. Visual Walkthrough" tab.\n2. Edit the Test Inputs (try changing 1234 to 509) — the steps update immediately.\n3. Switch between Number Lens, Story Lens, and Science Lens on any step.\n4. Click Play or Next to watch how each variable changes and read "Why this step?".\n5. Use Replay or the slider to review any tricky step before moving to Code & Trace.',
      codeMemory:
        'No code is required in this first lesson. Try bookmarking this lesson with the Bookmark button at the top right so you can always revisit the guide from your sidebar.',
    },
    sampleInputs: [{ name: 'n', label: 'Try Input (n)', defaultValue: '1234' }],
    sampleOutput: '4321',
    testCases: [
      { label: 'Default example', inputs: [1234], inputSummary: 'n = 1234', expectedOutput: '4321' },
      { label: 'Another number', inputs: [509], inputSummary: 'n = 509', expectedOutput: '905' },
    ],
    starterPython: '',
    solutionPython: '# Orientation lesson — practice switching the 3 lenses above!\n',
    solutionC: '#include <stdio.h>\n\nint main() {\n    int n;\n    scanf("%d", &n);\n    printf("%d\\n", n);\n    return 0;\n}\n',
    flowchart: decisionFlow({
      inputLabel: 'Read n',
      condition: 'Choose Lens?',
      yesLabel: 'Play / Next',
      noLabel: 'Change Input',
      yesNote: 'Watch the step-by-step animation and read Why this step?.',
      noNote: 'Edit Test Inputs to recompute every step live.',
    }),
    source: 'Getting Started Guide',
  },
  {
    id: 'gs-2',
    chapterId: 'getting-started',
    order: 2,
    shortTitle: 'All Build Flowchart Options',
    prompt:
      'Explore every tool available inside the "2. Build Flowchart" tab: adding Start/End, Input/Output, Process, and Diamond Decision blocks, drawing connectors (including Yes and No branches), moving blocks, Undo/Redo, two-click Delete Mode, Delete Selected, and Load Reference.',
    subtopic: 'Orientation · Lesson 2',
    difficulty: 'Easy',
    points: 5,
    summary: 'Learn every shape, connector, Yes/No diamond branch, and editing control in the Flowchart Builder.',
    hints: [
      'Click "2. Build Flowchart" to open the interactive canvas — blocks expand downward automatically with easy scrolling.',
      'Use the diamond Decision block whenever a question has two paths; connect one edge labeled "Yes" and another labeled "No".',
      'To delete any block or arrow quickly, turn on Delete Mode and click the item twice — or select it and click Delete Selected.',
    ],
    lenses: {
      intuitive:
        'The Flowchart Builder is like a magnetic whiteboard for planning logic before coding:\n• Oval (Start / Stop) marks where the program begins and ends.\n• Parallelogram (Input / Output) reads inputs or prints answers.\n• Rectangle (Process) does calculations like sum = a + b.\n• Diamond (Decision) asks a Yes/No question and splits into two clear paths.',
      algorithmic:
        'All options inside Build Flowchart:\n1. Add Block buttons: Start, Input/Output, Process, Decision (Diamond), Stop.\n2. Drag & Drop: drag any block anywhere; the canvas expands downward automatically.\n3. Double-click or edit label: rename what each block does.\n4. Connect blocks: choose source → target (Decision blocks give both Yes and No branch options!).\n5. Two-click Delete Mode & Delete Selected: remove mistakes effortlessly.\n6. Undo / Redo: step backward or forward through your edits.\n7. Load Reference: load the sample diagram anytime to compare with yours.',
      codeMemory:
        'You will use the Flowchart Builder throughout Simple Math Logic, Conditional Problems, and Looping Problems. After looping problems, chapters focus directly on algorithms and writing C code.',
    },
    sampleInputs: [{ name: 'n', label: 'Sample Value (n)', defaultValue: '8' }],
    sampleOutput: 'Even',
    testCases: [
      { label: 'Yes path (even)', inputs: [8], inputSummary: 'n = 8', expectedOutput: 'Even' },
      { label: 'No path (odd)', inputs: [5], inputSummary: 'n = 5', expectedOutput: 'Odd' },
    ],
    starterPython: '',
    solutionPython: '# Practice all Flowchart Builder options in Tab 2!\n',
    solutionC: '#include <stdio.h>\n\nint main() {\n    int n;\n    scanf("%d", &n);\n    if (n % 2 == 0) {\n        printf("Even\\n");\n    } else {\n        printf("Odd\\n");\n    }\n    return 0;\n}\n',
    flowchart: decisionFlow({
      inputLabel: 'Add Blocks',
      condition: 'Need a Decision?',
      yesLabel: 'Diamond (Yes / No)',
      noLabel: 'Process Box',
      yesNote: 'Wire both Yes and No branches from the diamond block.',
      noNote: 'Connect sequential blocks from top to bottom.',
    }),
    source: 'Getting Started Guide',
  },
  {
    id: 'gs-3',
    chapterId: 'getting-started',
    order: 3,
    shortTitle: 'How Code & Trace Works',
    prompt:
      'Practice writing a short C program in the "3. Code & Trace" tab, using color-highlighted syntax, automatic indentation (Tab & Enter), Format, visible Sample Test Cases, Custom Input, and the single-screen step-by-step memory visualizer.',
    subtopic: 'Orientation · Lesson 3',
    difficulty: 'Easy',
    points: 5,
    summary: 'Write C code with colors and auto-indent, test custom inputs, and step through memory frames.',
    hints: [
      'Notice the colors while you type: data types like int/float, functions like printf/scanf, keywords like if/else/for, strings, and numbers each have their own color.',
      'Press Enter after "{" or press Tab to indent smoothly — or click "Format" to tidy your indentation in one click.',
      'Try typing a mistake (like "]" instead of "}") and click Visualize Execution to see the error explained in simple words.',
    ],
    lenses: {
      intuitive:
        'Code & Trace gives you X-ray vision into your C program. Instead of guessing why an answer came out wrong, click "Visualize Execution" and watch the arrow walk down one line at a time while every variable box updates beside it — all fitting right inside your window.',
      algorithmic:
        '1. Open the "3. Code & Trace" tab.\n2. Type your C code (use Tab/Enter for clean indentation, or click Format).\n3. Click any visible Sample Test Case to load its input, OR type your own value in Custom Input.\n4. Click "Visualize Execution" — the entire trace (controls, colored code, current explanation, memory boxes, and stdout) fits in one screen.\n5. Use Prev / Next / Play / slider to inspect every variable change.\n6. If you make a typo (missing ";", "]" instead of "}", undeclared variable), read the plain-English fix suggestion.',
      codeMemory:
        'Sample program to try typing yourself:\n#include <stdio.h>\nint main() {\n    int n;\n    scanf("%d", &n);\n    if (n > 0) {\n        printf("Positive");\n    } else if (n < 0) {\n        printf("Negative");\n    } else {\n        printf("Zero");\n    }\n    return 0;\n}',
    },
    sampleInputs: [{ name: 'n', label: 'Number (n)', defaultValue: '-5' }],
    sampleOutput: 'Negative',
    testCases: [
      { label: 'Positive number', inputs: [12], inputSummary: 'n = 12', expectedOutput: 'Positive' },
      { label: 'Negative number', inputs: [-5], inputSummary: 'n = -5', expectedOutput: 'Negative' },
      { label: 'Zero', inputs: [0], inputSummary: 'n = 0', expectedOutput: 'Zero' },
    ],
    starterPython: '',
    solutionPython: '# Try typing the C program in Tab 3 and tracing it!\n',
    solutionC: '#include <stdio.h>\n\nint main() {\n    int n;\n    scanf("%d", &n);\n    if (n > 0) {\n        printf("Positive");\n    } else if (n < 0) {\n        printf("Negative");\n    } else {\n        printf("Zero");\n    }\n    return 0;\n}\n',
    flowchart: decisionFlow({
      inputLabel: 'Write C Code',
      condition: 'Any Typo?',
      yesLabel: 'Read Simple Error',
      noLabel: 'Step Memory Frames',
      yesNote: 'Fix the highlighted line using the plain-English tip.',
      noNote: 'Step through variables and printed output in one window.',
    }),
    source: 'Getting Started Guide',
  },
];

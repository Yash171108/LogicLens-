import type { FlowchartEdge, FlowchartGraph, FlowchartNode } from '../types.ts';

export function linearFlow(steps: Array<{ shape: FlowchartNode['shape']; label: string; note?: string }>): FlowchartGraph {
  const nodes: FlowchartNode[] = steps.map((s, idx) => ({
    id: `n${idx + 1}`,
    shape: s.shape,
    label: s.label,
    x: 240,
    y: 44 + idx * 108,
    note: s.note,
  }));
  const edges: FlowchartEdge[] = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    edges.push({ id: `e${i + 1}`, from: nodes[i].id, to: nodes[i + 1].id, branch: 'default' });
  }
  return { nodes, edges };
}

export function decisionFlow(opts: {
  inputLabel: string;
  prepLabel?: string;
  condition: string;
  yesLabel: string;
  noLabel: string;
  yesNote?: string;
  noNote?: string;
}): FlowchartGraph {
  const nodes: FlowchartNode[] = [
    { id: 'n1', shape: 'start', label: 'Start', x: 250, y: 36, note: 'Begin program execution.' },
    { id: 'n2', shape: 'io', label: opts.inputLabel, x: 250, y: 132, note: 'Collect values from user input.' },
  ];
  const edges: FlowchartEdge[] = [{ id: 'e1', from: 'n1', to: 'n2', branch: 'default' }];
  let decisionY = 236;
  let lastId = 'n2';
  if (opts.prepLabel) {
    nodes.push({ id: 'nPrep', shape: 'process', label: opts.prepLabel, x: 250, y: 228, note: 'Prepare intermediate calculation.' });
    edges.push({ id: 'ePrep', from: 'n2', to: 'nPrep', branch: 'default' });
    lastId = 'nPrep';
    decisionY = 330;
  }
  nodes.push(
    { id: 'nDec', shape: 'decision', label: opts.condition, x: 250, y: decisionY, note: 'Evaluate branch condition (Yes or No).' },
    { id: 'nYes', shape: 'io', label: opts.yesLabel, x: 96, y: decisionY + 132, note: opts.yesNote || 'Executed when condition is True.' },
    { id: 'nNo', shape: 'io', label: opts.noLabel, x: 404, y: decisionY + 132, note: opts.noNote || 'Executed when condition is False.' },
    { id: 'nEnd', shape: 'end', label: 'Stop', x: 250, y: decisionY + 242, note: 'End of program.' }
  );
  edges.push(
    { id: 'eToDec', from: lastId, to: 'nDec', branch: 'default' },
    { id: 'eYes', from: 'nDec', to: 'nYes', branch: 'yes', label: 'Yes' },
    { id: 'eNo', from: 'nDec', to: 'nNo', branch: 'no', label: 'No' },
    { id: 'eYesEnd', from: 'nYes', to: 'nEnd', branch: 'default' },
    { id: 'eNoEnd', from: 'nNo', to: 'nEnd', branch: 'default' }
  );
  return { nodes, edges };
}

export function loopFlow(opts: {
  inputLabel?: string;
  initLabel: string;
  condition: string;
  bodyLabel: string;
  updateLabel: string;
  finalLabel?: string;
}): FlowchartGraph {
  const nodes: FlowchartNode[] = [
    { id: 'n1', shape: 'start', label: 'Start', x: 250, y: 34, note: 'Begin program execution.' },
  ];
  const edges: FlowchartEdge[] = [];
  let y = 128;
  let prev = 'n1';
  if (opts.inputLabel) {
    nodes.push({ id: 'nIn', shape: 'io', label: opts.inputLabel, x: 250, y, note: 'Read loop limit or target value.' });
    edges.push({ id: 'eIn', from: prev, to: 'nIn', branch: 'default' });
    prev = 'nIn';
    y += 96;
  }
  nodes.push(
    { id: 'nInit', shape: 'process', label: opts.initLabel, x: 250, y, note: 'Initialize loop counter and accumulator.' },
    { id: 'nDec', shape: 'decision', label: opts.condition, x: 250, y: y + 102, note: 'Check if loop should continue.' },
    { id: 'nBody', shape: 'process', label: opts.bodyLabel, x: 250, y: y + 236, note: 'Perform work inside loop iteration.' },
    { id: 'nUpd', shape: 'process', label: opts.updateLabel, x: 90, y: y + 236, note: 'Advance loop variable toward exit.' }
  );
  edges.push(
    { id: 'eInit', from: prev, to: 'nInit', branch: 'default' },
    { id: 'eDec', from: 'nInit', to: 'nDec', branch: 'default' },
    { id: 'eYes', from: 'nDec', to: 'nBody', branch: 'yes', label: 'Yes' },
    { id: 'eUpd', from: 'nBody', to: 'nUpd', branch: 'default' },
    { id: 'eBack', from: 'nUpd', to: 'nDec', branch: 'default' }
  );
  if (opts.finalLabel) {
    nodes.push(
      { id: 'nOut', shape: 'io', label: opts.finalLabel, x: 432, y: y + 102, note: 'Output final computed result.' },
      { id: 'nEnd', shape: 'end', label: 'Stop', x: 432, y: y + 236, note: 'Program finished.' }
    );
    edges.push(
      { id: 'eNo', from: 'nDec', to: 'nOut', branch: 'no', label: 'No' },
      { id: 'eEnd', from: 'nOut', to: 'nEnd', branch: 'default' }
    );
  } else {
    nodes.push({ id: 'nEnd', shape: 'end', label: 'Stop', x: 432, y: y + 102, note: 'Loop completed.' });
    edges.push({ id: 'eNo', from: 'nDec', to: 'nEnd', branch: 'no', label: 'No' });
  }
  return { nodes, edges };
}

import type { FlowchartGraph, FlowchartNode } from '../types';

export interface SimStep {
  nodeId: string;
  edgeId?: string;
  branchTaken?: 'yes' | 'no' | 'default';
  label: string;
  explanation: string;
  variables: Record<string, string>;
  output: string[];
}

/**
 * Generates an animated execution sequence through any FlowchartGraph,
 * honoring explicit Yes/No branches on diamond Decision nodes.
 */
export function buildFlowchartAnimation(
  graph: FlowchartGraph,
  inputs: Record<string, string>,
  sampleOutput?: string
): SimStep[] {
  if (!graph.nodes.length) return [];
  const nodeMap = new Map<string, FlowchartNode>(graph.nodes.map((n) => [n.id, n]));
  const startNode = graph.nodes.find((n) => n.shape === 'start') || graph.nodes[0];

  const steps: SimStep[] = [];
  const vars: Record<string, string> = {};
  const output: string[] = [];
  const visitedCount = new Map<string, number>();

  let current: FlowchartNode | undefined = startNode;
  let lastEdgeId: string | undefined;
  let lastBranch: 'yes' | 'no' | 'default' = 'default';
  let safety = 0;

  while (current && safety++ < 18) {
    const count = (visitedCount.get(current.id) || 0) + 1;
    visitedCount.set(current.id, count);

    let explanation = current.note || '';
    if (current.shape === 'start') {
      explanation = 'Execution begins at the Start terminal oval.';
    } else if (current.shape === 'end') {
      explanation = 'Execution reaches Stop and completes cleanly.';
    } else if (current.shape === 'io') {
      if (/^read|get|input/i.test(current.label)) {
        Object.entries(inputs).forEach(([k, v]) => {
          vars[k] = v;
        });
        const entries = Object.entries(inputs).map(([k, v]) => `${k} = ${v}`).join(', ');
        explanation = entries
          ? `Read user input into memory: ${entries}.`
          : `Read required input (${current.label}).`;
      } else {
        const printed = sampleOutput ? sampleOutput.split('\n')[0] : current.label.replace(/^print\s*/i, '');
        if (output.length < 4) output.push(printed || current.label);
        explanation = `Display output on screen: ${printed || current.label}.`;
      }
    } else if (current.shape === 'process') {
      const m = current.label.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/);
      if (m) {
        vars[m[1]] = m[2].length > 16 ? 'computed' : m[2];
        explanation = `Process step updates ${m[1]} using "${m[2]}".`;
      } else {
        explanation = `Execute process step: ${current.label}.`;
      }
    } else if (current.shape === 'decision') {
      explanation = `Evaluate diamond condition "${current.label}". Follow the matching Yes or No path.`;
    }

    steps.push({
      nodeId: current.id,
      edgeId: lastEdgeId,
      branchTaken: lastBranch,
      label: current.label,
      explanation,
      variables: { ...vars },
      output: [...output],
    });

    if (current.shape === 'end') break;

    const outgoing = graph.edges.filter((e) => e.from === current!.id);
    if (!outgoing.length) break;

    // On decision nodes, choose Yes on first pass and No on subsequent pass (illustrating loop exit cleanly!)
    let nextEdge = outgoing[0];
    if (current.shape === 'decision') {
      const yesEdge = outgoing.find((e) => e.branch === 'yes' || /^yes$/i.test(e.label || ''));
      const noEdge = outgoing.find((e) => e.branch === 'no' || /^no$/i.test(e.label || ''));
      if (count >= 2 && noEdge) {
        nextEdge = noEdge;
      } else if (yesEdge) {
        nextEdge = yesEdge;
      }
    }

    lastEdgeId = nextEdge.id;
    lastBranch = nextEdge.branch || 'default';
    current = nodeMap.get(nextEdge.to);
  }

  return steps;
}

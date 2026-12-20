import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Copy,
  GitBranch,
  LayoutGrid,
  Link2,
  Maximize2,
  Pencil,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { EdgeBranch, FlowchartEdge, FlowchartGraph, FlowchartNode, NodeShape } from '../types';

interface FlowchartCanvasProps {
  graph: FlowchartGraph;
  editable?: boolean;
  onChange?: (next: FlowchartGraph) => void;
  activeNodeId?: string | null;
  activeEdgeId?: string | null;
  compactMobile?: boolean;
  onLoadReference?: () => void;
  onRunSim?: () => void;
}

const NODE_W = 164;
const NODE_H = 56;
const DIAMOND_HALF_W = 86;
const DIAMOND_HALF_H = 44;

const SHAPE_OPTIONS: { value: NodeShape; label: string }[] = [
  { value: 'start', label: 'Start (Oval)' },
  { value: 'io', label: 'Input / Output (Parallelogram)' },
  { value: 'process', label: 'Process (Rectangle)' },
  { value: 'decision', label: 'Decision (Diamond)' },
  { value: 'end', label: 'Stop (Oval)' },
];

function cloneGraph(g: FlowchartGraph): FlowchartGraph {
  return {
    nodes: g.nodes.map((n) => ({ ...n })),
    edges: g.edges.map((e) => ({ ...e })),
  };
}

function getAnchor(node: FlowchartNode, side: 'top' | 'bottom' | 'left' | 'right') {
  if (node.shape === 'decision') {
    if (side === 'top') return { x: node.x + NODE_W / 2, y: node.y };
    if (side === 'bottom') return { x: node.x + NODE_W / 2, y: node.y + DIAMOND_HALF_H * 2 };
    if (side === 'left') return { x: node.x + NODE_W / 2 - DIAMOND_HALF_W, y: node.y + DIAMOND_HALF_H };
    return { x: node.x + NODE_W / 2 + DIAMOND_HALF_W, y: node.y + DIAMOND_HALF_H };
  }
  if (side === 'top') return { x: node.x + NODE_W / 2, y: node.y };
  if (side === 'bottom') return { x: node.x + NODE_W / 2, y: node.y + NODE_H };
  if (side === 'left') return { x: node.x, y: node.y + NODE_H / 2 };
  return { x: node.x + NODE_W, y: node.y + NODE_H / 2 };
}

function getEdgePath(from: FlowchartNode, to: FlowchartNode, edge: FlowchartEdge) {
  let start = getAnchor(from, 'bottom');
  let end = getAnchor(to, 'top');

  const isDecision = from.shape === 'decision';
  const branch = edge.branch || 'default';

  if (isDecision && branch === 'yes') {
    if (to.x + NODE_W / 2 < from.x + NODE_W / 2 - 40) {
      start = getAnchor(from, 'left');
    } else if (to.x + NODE_W / 2 > from.x + NODE_W / 2 + 40) {
      start = getAnchor(from, 'right');
    } else {
      start = getAnchor(from, 'bottom');
    }
  } else if (isDecision && branch === 'no') {
    if (to.x + NODE_W / 2 > from.x + NODE_W / 2 + 40) {
      start = getAnchor(from, 'right');
    } else if (to.x + NODE_W / 2 < from.x + NODE_W / 2 - 40) {
      start = getAnchor(from, 'left');
    } else {
      start = getAnchor(from, 'bottom');
    }
  } else if (to.y < from.y) {
    // Loop-back edge (goes left around the stack and up into target)
    start = getAnchor(from, 'left');
    end = getAnchor(to, 'left');
    const laneX = Math.min(start.x, end.x) - 34;
    const d = `M ${start.x} ${start.y} L ${laneX} ${start.y} L ${laneX} ${end.y} L ${end.x} ${end.y}`;
    return { d, labelX: laneX - 6, labelY: (start.y + end.y) / 2, start, end };
  }

  // Orthogonal elbow or gentle curve
  if (Math.abs(start.x - end.x) < 12) {
    const d = `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
    return { d, labelX: start.x + 14, labelY: (start.y + end.y) / 2, start, end };
  }

  // Side exit from diamond -> horizontal then vertical drop into top of child
  if (start.y !== getAnchor(from, 'bottom').y) {
    const d = `M ${start.x} ${start.y} L ${end.x} ${start.y} L ${end.x} ${end.y}`;
    return { d, labelX: (start.x + end.x) / 2, labelY: start.y - 8, start, end };
  }

  const midY = (start.y + end.y) / 2;
  const d = `M ${start.x} ${start.y} L ${start.x} ${midY} L ${end.x} ${midY} L ${end.x} ${end.y}`;
  return { d, labelX: (start.x + end.x) / 2, labelY: midY - 6, start, end };
}

function wrapLabel(text: string, maxChars = 19): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length <= maxChars) {
      cur = (cur + ' ' + w).trim();
    } else {
      if (cur) lines.push(cur);
      cur = w.slice(0, maxChars);
    }
    if (lines.length === 2) break;
  }
  if (cur && lines.length < 2) lines.push(cur);
  return lines.length ? lines : ['Step'];
}

export function FlowchartCanvas({
  graph,
  editable = false,
  onChange,
  activeNodeId = null,
  activeEdgeId = null,
  compactMobile = false,
  onLoadReference,
  onRunSim,
}: FlowchartCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const labelInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const dragStartGraphRef = useRef<FlowchartGraph | null>(null);
  const dragMovedRef = useRef(false);
  const [connectState, setConnectState] = useState<{ fromId: string; branch: EdgeBranch } | null>(null);
  const [connectCursor, setConnectCursor] = useState<{ x: number; y: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    type: 'canvas' | 'node' | 'edge';
    clientX: number;
    clientY: number;
    svgX: number;
    svgY: number;
    targetId?: string;
  } | null>(null);
  const [quickFrom, setQuickFrom] = useState<string>('');
  const [quickTo, setQuickTo] = useState<string>('');
  const [quickBranch, setQuickBranch] = useState<EdgeBranch>('default');
  const [zoom, setZoom] = useState(1);
  const [extraHeight, setExtraHeight] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [deleteMode, setDeleteMode] = useState(false);

  // Undo / Redo stacks storing prior graph snapshots
  const [past, setPast] = useState<FlowchartGraph[]>([]);
  const [future, setFuture] = useState<FlowchartGraph[]>([]);

  const commitChange = useCallback(
    (next: FlowchartGraph, snapshot?: FlowchartGraph) => {
      if (!onChange) return;
      setPast((prev) => [...prev.slice(-29), cloneGraph(snapshot ?? graph)]);
      setFuture([]);
      onChange(next);
    },
    [graph, onChange]
  );

  const handleUndo = useCallback(() => {
    if (!onChange || past.length === 0) return;
    const previous = past[past.length - 1];
    setPast((prev) => prev.slice(0, -1));
    setFuture((prev) => [cloneGraph(graph), ...prev.slice(0, 29)]);
    onChange(previous);
    if (selectedId && !previous.nodes.some((n) => n.id === selectedId)) {
      setSelectedId(null);
    }
    if (selectedEdgeId && !previous.edges.some((e) => e.id === selectedEdgeId)) {
      setSelectedEdgeId(null);
    }
  }, [graph, onChange, past, selectedEdgeId, selectedId]);

  const handleRedo = useCallback(() => {
    if (!onChange || future.length === 0) return;
    const next = future[0];
    setFuture((prev) => prev.slice(1));
    setPast((prev) => [...prev.slice(-29), cloneGraph(graph)]);
    onChange(next);
  }, [future, graph, onChange]);

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedId) || null,
    [graph.nodes, selectedId]
  );

  const selectedEdge = useMemo(
    () => graph.edges.find((e) => e.id === selectedEdgeId) || null,
    [graph.edges, selectedEdgeId]
  );

  // Auto-expanding generous scrollable canvas dimensions
  const bounds = useMemo(() => {
    let maxX = 640;
    let maxY = editable ? 680 : 480;
    for (const n of graph.nodes) {
      maxX = Math.max(maxX, n.x + NODE_W + 120);
      const nh = n.shape === 'decision' ? DIAMOND_HALF_H * 2 : NODE_H;
      maxY = Math.max(maxY, n.y + nh + (editable ? 280 : 68));
    }
    return { w: maxX, h: maxY + extraHeight };
  }, [graph.nodes, editable, extraHeight]);

  const toSvgCoords = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left) / zoom,
      y: (clientY - rect.top) / zoom,
    };
  };

  const addNode = (shape: NodeShape, dropX?: number, dropY?: number) => {
    if (!onChange) return;
    const last = graph.nodes[graph.nodes.length - 1];
    const defaultLabels: Record<NodeShape, string> = {
      start: 'Start',
      end: 'Stop',
      io: 'Read / Print',
      process: 'Process Step',
      decision: 'Condition ?',
    };
    const nextY = dropY ?? (last ? last.y + (last.shape === 'decision' ? 148 : 112) : 48);
    const nextX = dropX ?? (last ? last.x : 240);
    const newNode: FlowchartNode = {
      id: `n-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
      shape,
      label: defaultLabels[shape],
      x: Math.max(24, Math.round(nextX / 10) * 10),
      y: Math.max(24, Math.round(nextY / 10) * 10),
    };
    commitChange({ nodes: [...graph.nodes, newNode], edges: graph.edges });
    setSelectedId(newNode.id);
    setSelectedEdgeId(null);
  };

  const duplicateNode = (id: string) => {
    if (!onChange) return;
    const orig = graph.nodes.find((n) => n.id === id);
    if (!orig) return;
    const copy: FlowchartNode = {
      ...orig,
      id: `n-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
      x: Math.max(16, orig.x + 28),
      y: Math.max(16, orig.y + (orig.shape === 'decision' ? 116 : 84)),
    };
    commitChange({ nodes: [...graph.nodes, copy], edges: graph.edges });
    setSelectedId(copy.id);
    setSelectedEdgeId(null);
  };

  const nudgeNode = (id: string, dx: number, dy: number) => {
    if (!onChange) return;
    commitChange({
      ...graph,
      nodes: graph.nodes.map((n) =>
        n.id === id ? { ...n, x: Math.max(16, n.x + dx), y: Math.max(16, n.y + dy) } : n
      ),
    });
  };

  const updateNodeLabel = (id: string, label: string) => {
    if (!onChange) return;
    onChange({
      ...graph,
      nodes: graph.nodes.map((n) => (n.id === id ? { ...n, label } : n)),
    });
  };

  const updateNodeNote = (id: string, note: string) => {
    if (!onChange) return;
    onChange({
      ...graph,
      nodes: graph.nodes.map((n) => (n.id === id ? { ...n, note } : n)),
    });
  };

  const updateNodeShape = (id: string, shape: NodeShape) => {
    if (!onChange) return;
    const nextNodes = graph.nodes.map((n) => (n.id === id ? { ...n, shape } : n));
    // If changing away from decision diamond, normalize outgoing branch labels
    const nextEdges =
      shape === 'decision'
        ? graph.edges
        : graph.edges.map((e) =>
            e.from === id && (e.branch === 'yes' || e.branch === 'no')
              ? { ...e, branch: 'default' as EdgeBranch, label: undefined }
              : e
          );
    commitChange({ nodes: nextNodes, edges: nextEdges });
  };

  const deleteNode = useCallback(
    (id: string) => {
      if (!onChange) return;
      commitChange({
        nodes: graph.nodes.filter((n) => n.id !== id),
        edges: graph.edges.filter((e) => e.from !== id && e.to !== id),
      });
      if (selectedId === id) setSelectedId(null);
      if (connectState?.fromId === id) setConnectState(null);
    },
    [commitChange, connectState?.fromId, graph.edges, graph.nodes, onChange, selectedId]
  );

  const deleteEdge = useCallback(
    (edgeId: string) => {
      if (!onChange) return;
      commitChange({ ...graph, edges: graph.edges.filter((e) => e.id !== edgeId) });
      if (selectedEdgeId === edgeId) setSelectedEdgeId(null);
    },
    [commitChange, graph, onChange, selectedEdgeId]
  );

  const updateEdge = (edgeId: string, patch: Partial<FlowchartEdge>) => {
    if (!onChange) return;
    const nextEdges = graph.edges.map((e) => {
      if (e.id !== edgeId) return e;
      const updated: FlowchartEdge = { ...e, ...patch };
      if (patch.branch !== undefined) {
        updated.label =
          patch.branch === 'yes' ? 'Yes' : patch.branch === 'no' ? 'No' : undefined;
      }
      return updated;
    });
    commitChange({ ...graph, edges: nextEdges });
  };

  const reverseEdge = (edgeId: string) => {
    if (!onChange) return;
    const nextEdges = graph.edges.map((e) =>
      e.id === edgeId ? { ...e, from: e.to, to: e.from } : e
    );
    commitChange({ ...graph, edges: nextEdges });
  };

  const createEdge = (fromId: string, toId: string, branch: EdgeBranch) => {
    if (!onChange || fromId === toId) return;
    const filtered = graph.edges.filter(
      (e) => !(e.from === fromId && (e.branch || 'default') === branch)
    );
    const edge: FlowchartEdge = {
      id: `e-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
      from: fromId,
      to: toId,
      branch,
      label: branch === 'yes' ? 'Yes' : branch === 'no' ? 'No' : undefined,
    };
    commitChange({ ...graph, edges: [...filtered, edge] });
    setConnectState(null);
    setConnectCursor(null);
    setSelectedEdgeId(edge.id);
    setSelectedId(null);
  };

  const handleAutoLayout = () => {
    if (!onChange) return;
    let y = 44;
    const placed = graph.nodes.map((n) => {
      const updated = { ...n, x: 240, y };
      y += n.shape === 'decision' ? 148 : 112;
      return updated;
    });
    commitChange({ ...graph, nodes: placed });
  };

  const handleClearCanvas = () => {
    if (!onChange) return;
    commitChange({ nodes: [], edges: [] });
    setSelectedId(null);
    setSelectedEdgeId(null);
    setConnectState(null);
    setConfirmClear(false);
  };

  // Keyboard shortcuts for Delete/Backspace, Undo/Redo, and Escape in editable mode
  useEffect(() => {
    if (!editable) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.key === 'Delete' || e.key === 'Backspace') && (selectedId || selectedEdgeId)) {
        e.preventDefault();
        if (selectedId) deleteNode(selectedId);
        else if (selectedEdgeId) deleteEdge(selectedEdgeId);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.key === 'Escape') {
        setConnectState(null);
        setConnectCursor(null);
        setContextMenu(null);
        setSelectedId(null);
        setSelectedEdgeId(null);
        setConfirmClear(false);
        setDeleteMode(false);
      }
    };
    const handleOutsideMouseDown = (ev: MouseEvent) => {
      if (ev.button === 2) return;
      if (menuRef.current && menuRef.current.contains(ev.target as Node)) return;
      setContextMenu(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', handleOutsideMouseDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', handleOutsideMouseDown, true);
    };
  }, [deleteEdge, deleteNode, editable, handleRedo, handleUndo, selectedEdgeId, selectedId]);

  const handlePointerDownNode = (e: React.PointerEvent, node: FlowchartNode) => {
    if (!editable || e.button === 2) return;
    e.stopPropagation();
    setContextMenu(null);

    if (deleteMode) {
      deleteNode(node.id);
      return;
    }

    if (connectState) {
      createEdge(connectState.fromId, node.id, connectState.branch);
      return;
    }

    setSelectedId(node.id);
    setSelectedEdgeId(null);
    setConfirmClear(false);
    const pt = toSvgCoords(e.clientX, e.clientY);
    dragStartGraphRef.current = cloneGraph(graph);
    dragMovedRef.current = false;
    setDraggingId(node.id);
    setDragOffset({ dx: pt.x - node.x, dy: pt.y - node.y });
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!editable) return;
    if (connectState) {
      setConnectCursor(toSvgCoords(e.clientX, e.clientY));
    }
    if (!draggingId || !onChange) return;
    const pt = toSvgCoords(e.clientX, e.clientY);
    const nx = Math.max(16, Math.round((pt.x - dragOffset.dx) / 8) * 8);
    const ny = Math.max(16, Math.round((pt.y - dragOffset.dy) / 8) * 8);
    dragMovedRef.current = true;
    onChange({
      ...graph,
      nodes: graph.nodes.map((n) => (n.id === draggingId ? { ...n, x: nx, y: ny } : n)),
    });
  };

  const handlePointerUp = () => {
    if (draggingId && dragMovedRef.current && dragStartGraphRef.current) {
      setPast((prev) => [...prev.slice(-29), dragStartGraphRef.current!]);
      setFuture([]);
    }
    dragStartGraphRef.current = null;
    dragMovedRef.current = false;
    setDraggingId(null);
  };

  const handlePaletteDragStart = (e: React.DragEvent, shape: NodeShape) => {
    e.dataTransfer.setData('application/x-ll-shape', shape);
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    if (!editable) return;
    e.preventDefault();
    const shape = e.dataTransfer.getData('application/x-ll-shape') as NodeShape;
    if (!shape) return;
    const pt = toSvgCoords(e.clientX, e.clientY);
    addNode(shape, pt.x - NODE_W / 2, pt.y - NODE_H / 2);
  };

  const nodeMap = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);

  // ── Read-only Animation View ──
  if (!editable) {
    return (
      <div
        className={`relative w-full overflow-auto rounded-xl border border-slate-200 blueprint-grid ${
          compactMobile ? 'h-[40svh] min-h-[220px] max-h-[340px] lg:h-[520px] lg:max-h-none' : 'min-h-[420px] max-h-[600px]'
        }`}
      >
        <svg
          viewBox={`0 0 ${bounds.w} ${bounds.h}`}
          className="w-full h-full min-w-[340px]"
          preserveAspectRatio="xMidYMin meet"
        >
          <defs>
            <marker id="arrow-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
            </marker>
            <marker id="arrow-emerald" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#059669" />
            </marker>
            <marker id="arrow-rose" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#E11D48" />
            </marker>
            <filter id="active-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#059669" floodOpacity="0.45" />
            </filter>
          </defs>

          {/* Edges */}
          {graph.edges.map((edge) => {
            const from = nodeMap.get(edge.from);
            const to = nodeMap.get(edge.to);
            if (!from || !to) return null;
            const { d, labelX, labelY } = getEdgePath(from, to, edge);
            const isActive = edge.id === activeEdgeId;
            const stroke =
              isActive
                ? '#059669'
                : edge.branch === 'yes'
                ? '#059669'
                : edge.branch === 'no'
                ? '#E11D48'
                : '#64748B';
            const marker =
              isActive || edge.branch === 'yes'
                ? 'url(#arrow-emerald)'
                : edge.branch === 'no'
                ? 'url(#arrow-rose)'
                : 'url(#arrow-slate)';

            return (
              <g key={edge.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isActive ? 3 : 1.75}
                  markerEnd={marker}
                  className={isActive ? 'edge-flow-active' : undefined}
                />
                {isActive && (
                  <circle r="5" fill="#059669">
                    <animateMotion dur="0.9s" repeatCount="indefinite" path={d} />
                  </circle>
                )}
                {(edge.label || edge.branch === 'yes' || edge.branch === 'no') && (
                  <g>
                    <rect
                      x={labelX - 16}
                      y={labelY - 10}
                      width={32}
                      height={18}
                      rx={4}
                      fill="var(--ll-surface)"
                      stroke={edge.branch === 'no' ? '#E11D48' : '#059669'}
                    />
                    <text
                      x={labelX}
                      y={labelY + 3}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      fill={edge.branch === 'no' ? '#F43F5E' : '#10B981'}
                      fontFamily="DM Sans, sans-serif"
                    >
                      {edge.label || (edge.branch === 'yes' ? 'Yes' : 'No')}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {graph.nodes.map((node) => {
            const active = node.id === activeNodeId;
            const lines = wrapLabel(node.label, node.shape === 'decision' ? 16 : 20);
            const cx = node.x + NODE_W / 2;
            const cy = node.shape === 'decision' ? node.y + DIAMOND_HALF_H : node.y + NODE_H / 2;

            return (
              <g key={node.id} filter={active ? 'url(#active-glow)' : undefined}>
                {node.shape === 'start' || node.shape === 'end' ? (
                  <rect
                    x={node.x + 14}
                    y={node.y + 4}
                    width={NODE_W - 28}
                    height={NODE_H - 8}
                    rx={24}
                    fill={active ? 'var(--ll-accent-50)' : node.shape === 'start' ? 'var(--ll-node-start)' : 'var(--ll-node-end)'}
                    stroke={active ? 'var(--ll-accent-600)' : node.shape === 'start' ? '#2E856E' : 'var(--ll-node-stroke)'}
                    strokeWidth={active ? 2.5 : 1.75}
                  />
                ) : node.shape === 'io' ? (
                  <polygon
                    points={`${node.x + 18},${node.y} ${node.x + NODE_W},${node.y} ${node.x + NODE_W - 18},${node.y + NODE_H} ${node.x},${node.y + NODE_H}`}
                    fill={active ? 'var(--ll-accent-50)' : 'var(--ll-node-io)'}
                    stroke={active ? 'var(--ll-accent-600)' : '#4A82C9'}
                    strokeWidth={active ? 2.5 : 1.75}
                  />
                ) : node.shape === 'decision' ? (
                  <polygon
                    points={`${cx},${node.y} ${cx + DIAMOND_HALF_W},${cy} ${cx},${node.y + DIAMOND_HALF_H * 2} ${cx - DIAMOND_HALF_W},${cy}`}
                    fill={active ? 'var(--ll-accent-50)' : 'var(--ll-node-dec)'}
                    stroke={active ? 'var(--ll-accent-600)' : '#C88E2B'}
                    strokeWidth={active ? 2.5 : 1.75}
                  />
                ) : (
                  <rect
                    x={node.x}
                    y={node.y}
                    width={NODE_W}
                    height={NODE_H}
                    rx={8}
                    fill={active ? 'var(--ll-accent-50)' : 'var(--ll-node-process)'}
                    stroke={active ? 'var(--ll-accent-600)' : 'var(--ll-node-stroke)'}
                    strokeWidth={active ? 2.5 : 1.75}
                  />
                )}

                {lines.map((line, i) => (
                  <text
                    key={i}
                    x={cx}
                    y={cy + (lines.length === 1 ? 4 : i === 0 ? -4 : 11)}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="600"
                    fill="var(--ll-node-text)"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {line}
                  </text>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  // ── Editable Spacious Drag-and-Drop Flowchart Builder ──
  const paletteItems: { shape: NodeShape; label: string; hint: string }[] = [
    { shape: 'start', label: 'Start', hint: 'Oval' },
    { shape: 'io', label: 'Input / Output', hint: 'Parallelogram' },
    { shape: 'process', label: 'Process', hint: 'Rectangle' },
    { shape: 'decision', label: 'Decision', hint: 'Diamond (Yes/No)' },
    { shape: 'end', label: 'Stop', hint: 'Oval' },
  ];

  return (
    <div className="space-y-4">
      {/* Palette & Canvas Controls */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">Add block:</span>
          {paletteItems.map((item) => (
            <button
              key={item.shape}
              type="button"
              draggable
              onDragStart={(e) => handlePaletteDragStart(e, item.shape)}
              onClick={() => addNode(item.shape)}
              title={`Drag or click to add ${item.hint}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-slate-50 text-slate-800 hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-800 transition-colors cursor-grab active:cursor-grabbing whitespace-nowrap"
            >
              {item.shape === 'decision' ? (
                <span className="w-2.5 h-2.5 rotate-45 border border-amber-600 bg-amber-100 inline-block" />
              ) : item.shape === 'io' ? (
                <span className="w-3 h-2 -skew-x-12 border border-blue-600 bg-blue-100 inline-block" />
              ) : item.shape === 'start' || item.shape === 'end' ? (
                <span className="w-3 h-2 rounded-full border border-emerald-700 bg-emerald-100 inline-block" />
              ) : (
                <span className="w-3 h-2 border border-slate-600 bg-white inline-block" />
              )}
              <Plus className="w-3 h-3 opacity-60" />
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={past.length === 0}
            className="p-1.5 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            className="p-1.5 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <span className="w-px h-5 bg-slate-200 mx-0.5 hidden sm:inline-block" />
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
            className="p-1.5 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-600 w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
            className="p-1.5 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleAutoLayout}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 cursor-pointer"
            title="Neatly stack all blocks vertically"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Auto-Arrange
          </button>
          <button
            type="button"
            onClick={() => setExtraHeight((h) => h + 320)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 cursor-pointer"
            title="Extend workspace height below"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Add Space
          </button>
          {onLoadReference && (
            <button
              type="button"
              onClick={() => {
                setPast((prev) => [...prev.slice(-29), cloneGraph(graph)]);
                setFuture([]);
                setConfirmClear(false);
                onLoadReference();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Sample
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setDeleteMode((v) => !v);
              setConnectState(null);
              setConfirmClear(false);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border rounded-md transition-colors cursor-pointer ${
              deleteMode
                ? 'bg-rose-600 text-white border-rose-600 hover:bg-rose-700'
                : 'border-rose-200 text-rose-700 bg-rose-50/70 hover:bg-rose-100'
            }`}
            title="Turn on Delete Mode, then click any block or arrow to remove it"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {deleteMode ? 'Done Deleting' : 'Delete Mode'}
          </button>

          {(selectedId || selectedEdgeId) && !deleteMode && (
            <button
              type="button"
              onClick={() => {
                if (selectedId) deleteNode(selectedId);
                else if (selectedEdgeId) deleteEdge(selectedEdgeId);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-rose-600 text-white rounded-md hover:bg-rose-700 cursor-pointer"
              title="Delete the selected block or arrow"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Selected
            </button>
          )}

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => {
                setConfirmClear(true);
                setDeleteMode(false);
              }}
              disabled={graph.nodes.length === 0 && graph.edges.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 text-slate-600 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              title="Clear all blocks and arrows"
            >
              Clear All
            </button>
          ) : (
            <div className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-50 border border-rose-300">
              <span className="text-[11px] font-semibold text-rose-800 mr-1">Clear all?</span>
              <button
                type="button"
                onClick={handleClearCanvas}
                className="px-2 py-0.5 text-[11px] font-semibold bg-rose-600 text-white rounded hover:bg-rose-700 cursor-pointer"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {onRunSim && (
            <button
              type="button"
              onClick={onRunSim}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Test Flow
            </button>
          )}
        </div>
      </div>

      {/* Active Delete Mode Banner */}
      {deleteMode && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900">
          <span className="font-medium">
            Delete Mode is ON — click any block or arrow on the canvas to remove it immediately. Use Undo if you remove one by mistake.
          </span>
          <button
            type="button"
            onClick={() => setDeleteMode(false)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      )}

      {/* Quick hint strip explaining right-click + port connections */}
      {!deleteMode && !connectState && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
          <span>
            <strong>Right-click</strong> anywhere on the canvas to add blocks, or right-click any block/arrow to connect, rename, change shape, reverse, duplicate, or delete.
          </span>
          <span className="text-slate-500 font-medium">
            Tip: Click the round dot on any block to wire an arrow
          </span>
        </div>
      )}

      {/* Active Connect Mode Banner */}
      {connectState && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          <span className="font-medium">
            {connectState.branch === 'yes'
              ? 'Click any target block below to attach the YES branch (or right-click it → Connect Here).'
              : connectState.branch === 'no'
              ? 'Click any target block below to attach the NO branch (or right-click it → Connect Here).'
              : 'Click any target block below to connect the arrow (or right-click it → Connect Here).'}
          </span>
          <button
            type="button"
            onClick={() => {
              setConnectState(null);
              setConnectCursor(null);
            }}
            className="font-semibold underline cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Main Split: Spacious Scrollable Canvas + Block/Connection Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div
          className="lg:col-span-8 h-[560px] sm:h-[680px] overflow-auto rounded-xl border border-slate-200 blueprint-grid relative"
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleCanvasDrop}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          {graph.nodes.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-6 text-center">
              <p className="font-display text-base font-bold text-slate-700">Canvas is empty</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Click or drag blocks from the toolbar above to start designing your flowchart.
              </p>
            </div>
          )}

          <svg
            ref={svgRef}
            width={bounds.w * zoom}
            height={bounds.h * zoom}
            viewBox={`0 0 ${bounds.w} ${bounds.h}`}
            className="block select-none"
            onContextMenu={(ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              const pt = toSvgCoords(ev.clientX, ev.clientY);
              setContextMenu({
                type: 'canvas',
                clientX: ev.clientX,
                clientY: ev.clientY,
                svgX: pt.x,
                svgY: pt.y,
              });
            }}
            onClick={() => {
              setContextMenu(null);
              if (!connectState) {
                setSelectedId(null);
                setSelectedEdgeId(null);
              }
            }}
          >
            <defs>
              <marker id="b-arrow-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
              </marker>
              <marker id="b-arrow-yes" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#059669" />
              </marker>
              <marker id="b-arrow-no" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#E11D48" />
              </marker>
              <marker id="b-arrow-selected" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F172A" />
              </marker>
            </defs>

            {/* Edges — click to select & edit/change/delete */}
            {graph.edges.map((edge) => {
              const from = nodeMap.get(edge.from);
              const to = nodeMap.get(edge.to);
              if (!from || !to) return null;
              const { d, labelX, labelY } = getEdgePath(from, to, edge);
              const isYes = edge.branch === 'yes';
              const isNo = edge.branch === 'no';
              const isSelEdge = edge.id === selectedEdgeId;
              return (
                <g
                  key={edge.id}
                  className="group cursor-pointer"
                  onContextMenu={(ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    setSelectedEdgeId(edge.id);
                    setSelectedId(null);
                    const pt = toSvgCoords(ev.clientX, ev.clientY);
                    setContextMenu({
                      type: 'edge',
                      clientX: ev.clientX,
                      clientY: ev.clientY,
                      svgX: pt.x,
                      svgY: pt.y,
                      targetId: edge.id,
                    });
                  }}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    setContextMenu(null);
                    if (deleteMode) {
                      deleteEdge(edge.id);
                      return;
                    }
                    setSelectedEdgeId(edge.id);
                    setSelectedId(null);
                  }}
                >
                  <path d={d} fill="none" stroke="transparent" strokeWidth={16} />
                  {isSelEdge && (
                    <path d={d} fill="none" stroke="#CBD5E1" strokeWidth={8} strokeLinecap="round" />
                  )}
                  <path
                    d={d}
                    fill="none"
                    stroke={deleteMode ? '#E11D48' : isSelEdge ? '#0F172A' : isYes ? '#059669' : isNo ? '#E11D48' : '#64748B'}
                    strokeWidth={isSelEdge ? 2.8 : 2}
                    strokeDasharray={isSelEdge ? '6 3' : undefined}
                    markerEnd={
                      isSelEdge
                        ? 'url(#b-arrow-selected)'
                        : isYes
                        ? 'url(#b-arrow-yes)'
                        : isNo
                        ? 'url(#b-arrow-no)'
                        : 'url(#b-arrow-slate)'
                    }
                  />
                  {(isYes || isNo || edge.label) && (
                    <g>
                      <rect
                        x={labelX - 18}
                        y={labelY - 10}
                        width={36}
                        height={18}
                        rx={4}
                        fill="var(--ll-surface)"
                        stroke={isSelEdge ? 'var(--ll-node-text)' : isNo ? '#E11D48' : '#059669'}
                        strokeWidth={isSelEdge ? 1.5 : 1}
                      />
                      <text
                        x={labelX}
                        y={labelY + 3}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill={isSelEdge ? 'var(--ll-node-text)' : isNo ? '#F43F5E' : '#10B981'}
                      >
                        {edge.label || (isYes ? 'Yes' : 'No')}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Nodes */}
            {graph.nodes.map((node) => {
              const selected = node.id === selectedId || node.id === activeNodeId;
              const lines = wrapLabel(node.label, node.shape === 'decision' ? 16 : 20);
              const cx = node.x + NODE_W / 2;
              const cy = node.shape === 'decision' ? node.y + DIAMOND_HALF_H : node.y + NODE_H / 2;
              const delX = node.shape === 'decision' ? cx + DIAMOND_HALF_W - 8 : node.x + NODE_W - 2;
              const delY = node.shape === 'decision' ? node.y + 8 : node.y + 2;

              return (
                <g
                  key={node.id}
                  className={
                    deleteMode
                      ? 'cursor-pointer hover:opacity-75 transition-opacity'
                      : connectState && connectState.fromId !== node.id
                      ? 'cursor-crosshair'
                      : 'cursor-move'
                  }
                  onPointerDown={(e) => handlePointerDownNode(e, node)}
                  onContextMenu={(ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    setSelectedId(node.id);
                    setSelectedEdgeId(null);
                    const pt = toSvgCoords(ev.clientX, ev.clientY);
                    setContextMenu({
                      type: 'node',
                      clientX: ev.clientX,
                      clientY: ev.clientY,
                      svgX: pt.x,
                      svgY: pt.y,
                      targetId: node.id,
                    });
                  }}
                >
                  {node.shape === 'start' || node.shape === 'end' ? (
                    <rect
                      x={node.x + 14}
                      y={node.y + 4}
                      width={NODE_W - 28}
                      height={NODE_H - 8}
                      rx={24}
                      fill={node.shape === 'start' ? 'var(--ll-node-start)' : 'var(--ll-node-end)'}
                      stroke={selected ? 'var(--ll-accent-600)' : node.shape === 'start' ? '#2E856E' : 'var(--ll-node-stroke)'}
                      strokeWidth={selected ? 2.5 : 1.75}
                    />
                  ) : node.shape === 'io' ? (
                    <polygon
                      points={`${node.x + 18},${node.y} ${node.x + NODE_W},${node.y} ${node.x + NODE_W - 18},${node.y + NODE_H} ${node.x},${node.y + NODE_H}`}
                      fill="var(--ll-node-io)"
                      stroke={selected ? 'var(--ll-accent-600)' : '#4A82C9'}
                      strokeWidth={selected ? 2.5 : 1.75}
                    />
                  ) : node.shape === 'decision' ? (
                    <>
                      {/* True Geometric Diamond Decision Shape */}
                      <polygon
                        points={`${cx},${node.y} ${cx + DIAMOND_HALF_W},${cy} ${cx},${node.y + DIAMOND_HALF_H * 2} ${cx - DIAMOND_HALF_W},${cy}`}
                        fill="var(--ll-node-dec)"
                        stroke={selected ? 'var(--ll-accent-600)' : '#C88E2B'}
                        strokeWidth={selected ? 2.8 : 1.9}
                      />
                      {/* Explicit YES and NO interactive branch ports */}
                      <g
                        className="cursor-pointer"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedId(node.id);
                          setSelectedEdgeId(null);
                          setConnectState({ fromId: node.id, branch: 'yes' });
                        }}
                      >
                        <circle cx={cx - DIAMOND_HALF_W} cy={cy} r="7" fill="#059669" stroke="#FFFFFF" strokeWidth="2" />
                        <text x={cx - DIAMOND_HALF_W - 10} y={cy - 10} textAnchor="end" fontSize="10" fontWeight="700" fill="#10B981">
                          Yes
                        </text>
                      </g>
                      <g
                        className="cursor-pointer"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedId(node.id);
                          setSelectedEdgeId(null);
                          setConnectState({ fromId: node.id, branch: 'no' });
                        }}
                      >
                        <circle cx={cx + DIAMOND_HALF_W} cy={cy} r="7" fill="#E11D48" stroke="#FFFFFF" strokeWidth="2" />
                        <text x={cx + DIAMOND_HALF_W + 10} y={cy - 10} textAnchor="start" fontSize="10" fontWeight="700" fill="#F43F5E">
                          No
                        </text>
                      </g>
                    </>
                  ) : (
                    <rect
                      x={node.x}
                      y={node.y}
                      width={NODE_W}
                      height={NODE_H}
                      rx={8}
                      fill="var(--ll-node-process)"
                      stroke={selected ? 'var(--ll-accent-600)' : 'var(--ll-node-stroke)'}
                      strokeWidth={selected ? 2.5 : 1.75}
                    />
                  )}

                  {lines.map((line, i) => (
                    <text
                      key={i}
                      x={cx}
                      y={cy + (lines.length === 1 ? 4 : i === 0 ? -4 : 11)}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="600"
                      fill="var(--ll-node-text)"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {line}
                    </text>
                  ))}

                  {/* Interactive bottom output connection port for non-decision blocks (click to start arrow!) */}
                  {node.shape !== 'decision' && node.shape !== 'end' && !deleteMode && (
                    <g
                      className="cursor-crosshair"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setContextMenu(null);
                        setSelectedId(node.id);
                        setSelectedEdgeId(null);
                        setConnectState({ fromId: node.id, branch: 'default' });
                        setConnectCursor(getAnchor(node, 'bottom'));
                      }}
                    >
                      <title>Click to connect an arrow from this block</title>
                      <circle
                        cx={cx}
                        cy={node.y + NODE_H}
                        r="7"
                        fill="var(--ll-accent-600)"
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                    </g>
                  )}

                  {/* Inline quick-delete button on the selected SVG block */}
                  {(node.id === selectedId || deleteMode) && (
                    <g
                      className="cursor-pointer"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        deleteNode(node.id);
                      }}
                    >
                      <title>Delete block</title>
                      <circle cx={delX} cy={delY} r="12" fill="#E11D48" stroke="#FFFFFF" strokeWidth="2.2" />
                      <line x1={delX - 4} y1={delY - 4} x2={delX + 4} y2={delY + 4} stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
                      <line x1={delX + 4} y1={delY - 4} x2={delX - 4} y2={delY + 4} stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
                    </g>
                  )}
                </g>
              );
            })}

            {/* Live preview dashed wire while connecting */}
            {connectState && connectCursor && (() => {
              const src = nodeMap.get(connectState.fromId);
              if (!src) return null;
              const start =
                src.shape === 'decision'
                  ? connectState.branch === 'yes'
                    ? getAnchor(src, 'left')
                    : connectState.branch === 'no'
                    ? getAnchor(src, 'right')
                    : getAnchor(src, 'bottom')
                  : getAnchor(src, 'bottom');
              const stroke =
                connectState.branch === 'yes'
                  ? '#059669'
                  : connectState.branch === 'no'
                  ? '#E11D48'
                  : 'var(--ll-accent-600)';
              return (
                <line
                  x1={start.x}
                  y1={start.y}
                  x2={connectCursor.x}
                  y2={connectCursor.y}
                  stroke={stroke}
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  pointerEvents="none"
                  markerEnd={
                    connectState.branch === 'yes'
                      ? 'url(#b-arrow-yes)'
                      : connectState.branch === 'no'
                      ? 'url(#b-arrow-no)'
                      : 'url(#b-arrow-slate)'
                  }
                />
              );
            })()}
          </svg>
        </div>

        {/* Side Inspector for Editing Blocks & Connections */}
        <aside className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 space-y-5">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              {selectedNode
                ? `Edit ${selectedNode.shape === 'decision' ? 'Decision Diamond' : selectedNode.shape} block`
                : selectedEdge
                ? 'Edit Connection'
                : 'Block Inspector'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Click any block or arrow to change, move, duplicate, or delete it. Press <kbd className="px-1 py-0.5 bg-slate-100 rounded text-[10px] font-mono">Delete</kbd> to remove the selected item.
            </p>
          </div>

          {selectedNode ? (
            <div className="space-y-4">
              {/* Change Block Shape */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Block Shape</label>
                <select
                  value={selectedNode.shape}
                  onChange={(e) => updateNodeShape(selectedNode.id, e.target.value as NodeShape)}
                  className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                >
                  {SHAPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Edit Label */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Block Label</label>
                <input
                  ref={labelInputRef}
                  type="text"
                  value={selectedNode.label}
                  onChange={(e) => updateNodeLabel(selectedNode.id, e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              {/* Edit Explanation Note */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Step Note (for animation)</label>
                <textarea
                  rows={2}
                  value={selectedNode.note ?? ''}
                  onChange={(e) => updateNodeNote(selectedNode.id, e.target.value)}
                  placeholder="Optional note explaining what this step does..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 resize-none"
                />
              </div>

              {/* Branch Connections */}
              {selectedNode.shape === 'decision' ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                    <GitBranch className="w-3.5 h-3.5 text-amber-600" />
                    Diamond Branch Connections
                  </p>
                  <button
                    type="button"
                    onClick={() => setConnectState({ fromId: selectedNode.id, branch: 'yes' })}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-lg hover:bg-emerald-100 cursor-pointer"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    Connect YES branch (True)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConnectState({ fromId: selectedNode.id, branch: 'no' })}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-300 rounded-lg hover:bg-rose-100 cursor-pointer"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    Connect NO branch (False)
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConnectState({ fromId: selectedNode.id, branch: 'default' })}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  Connect arrow to another block
                </button>
              )}

              {/* Touch-Friendly Nudge & Duplicate / Delete Row */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] text-slate-500 mr-1">Move:</span>
                  <button
                    type="button"
                    onClick={() => nudgeNode(selectedNode.id, -16, 0)}
                    className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 text-slate-600 cursor-pointer"
                    title="Move left"
                    aria-label="Move block left"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeNode(selectedNode.id, 0, -16)}
                    className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 text-slate-600 cursor-pointer"
                    title="Move up"
                    aria-label="Move block up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeNode(selectedNode.id, 0, 16)}
                    className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 text-slate-600 cursor-pointer"
                    title="Move down"
                    aria-label="Move block down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeNode(selectedNode.id, 16, 0)}
                    className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 text-slate-600 cursor-pointer"
                    title="Move right"
                    aria-label="Move block right"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => duplicateNode(selectedNode.id)}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => deleteNode(selectedNode.id)}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-rose-700 border border-rose-200 rounded-lg hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Block
                </button>
              </div>
            </div>
          ) : selectedEdge ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">Connection Properties</span>
                <button
                  type="button"
                  onClick={() => setSelectedEdgeId(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Close connection editor"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">From Block</label>
                <select
                  value={selectedEdge.from}
                  onChange={(e) => {
                    const nextFrom = e.target.value;
                    if (nextFrom !== selectedEdge.to) {
                      updateEdge(selectedEdge.id, { from: nextFrom });
                    }
                  }}
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                >
                  {graph.nodes.map((n) => (
                    <option key={n.id} value={n.id} disabled={n.id === selectedEdge.to}>
                      {n.label} ({n.shape})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">To Target Block</label>
                <select
                  value={selectedEdge.to}
                  onChange={(e) => {
                    const nextTo = e.target.value;
                    if (nextTo !== selectedEdge.from) {
                      updateEdge(selectedEdge.id, { to: nextTo });
                    }
                  }}
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                >
                  {graph.nodes.map((n) => (
                    <option key={n.id} value={n.id} disabled={n.id === selectedEdge.from}>
                      {n.label} ({n.shape})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Branch Type</label>
                <select
                  value={selectedEdge.branch || 'default'}
                  onChange={(e) => updateEdge(selectedEdge.id, { branch: e.target.value as EdgeBranch })}
                  className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg"
                >
                  <option value="default">Normal Arrow</option>
                  <option value="yes">Yes (True branch)</option>
                  <option value="no">No (False branch)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => reverseEdge(selectedEdge.id)}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  Reverse
                </button>
                <button
                  type="button"
                  onClick={() => deleteEdge(selectedEdge.id)}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-rose-700 border border-rose-200 rounded-lg hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-600 space-y-2">
              <p className="font-semibold text-slate-800">Quick tips:</p>
              <p>• <strong>Right-click</strong> the canvas to add blocks right at your cursor.</p>
              <p>• <strong>Right-click</strong> any block to connect, rename, change shape, duplicate, or delete it.</p>
              <p>• Click the round port dot on any block (or green <strong>Yes</strong> / red <strong>No</strong> ports on diamonds) to draw a connection arrow.</p>
            </div>
          )}

          {/* Quick Add Connection Form (2-click wiring without dragging) */}
          {graph.nodes.length >= 2 && (
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-emerald-700" />
                Quick Connect Blocks
              </p>
              <div className="grid grid-cols-1 gap-2">
                <select
                  value={quickFrom}
                  onChange={(e) => setQuickFrom(e.target.value)}
                  aria-label="Source block"
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                >
                  <option value="">From block...</option>
                  {graph.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.label} ({n.shape})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={quickBranch}
                    onChange={(e) => setQuickBranch(e.target.value as EdgeBranch)}
                    aria-label="Connection branch type"
                    className="px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="default">Normal Arrow</option>
                    <option value="yes">Yes (True)</option>
                    <option value="no">No (False)</option>
                  </select>
                  <select
                    value={quickTo}
                    onChange={(e) => setQuickTo(e.target.value)}
                    aria-label="Target block"
                    className="px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                  >
                    <option value="">To block...</option>
                    {graph.nodes
                      .filter((n) => n.id !== quickFrom)
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.label}
                        </option>
                      ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={!quickFrom || !quickTo || quickFrom === quickTo}
                  onClick={() => {
                    createEdge(quickFrom, quickTo, quickBranch);
                    setQuickTo('');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Connection
                </button>
              </div>
            </div>
          )}

          {/* Outgoing Edges Summary */}
          {graph.edges.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <p className="text-xs font-medium text-slate-700">Connections ({graph.edges.length})</p>
              <div className="max-h-48 overflow-auto space-y-1.5">
                {graph.edges.map((e) => {
                  const f = nodeMap.get(e.from);
                  const t = nodeMap.get(e.to);
                  if (!f || !t) return null;
                  const active = e.id === selectedEdgeId;
                  return (
                    <div
                      key={e.id}
                      onClick={() => {
                        setSelectedEdgeId(e.id);
                        setSelectedId(null);
                      }}
                      className={`flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-md cursor-pointer transition-colors ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate font-mono text-[11px]">
                        {f.label} → {e.branch === 'yes' ? '[Yes] ' : e.branch === 'no' ? '[No] ' : ''}
                        {t.label}
                      </span>
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          deleteEdge(e.id);
                        }}
                        className={`shrink-0 cursor-pointer ${
                          active ? 'text-rose-300 hover:text-rose-200' : 'text-slate-400 hover:text-rose-600'
                        }`}
                        title="Remove connection"
                        aria-label="Remove connection"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Right-Click Context Menu (Canvas, Node, or Edge) */}
      {contextMenu && (() => {
        const menuW = 224;
        const menuH = contextMenu.type === 'node' ? 320 : contextMenu.type === 'canvas' ? 270 : 185;
        const left =
          typeof window !== 'undefined'
            ? Math.max(8, Math.min(window.innerWidth - menuW - 8, contextMenu.clientX))
            : contextMenu.clientX;
        const top =
          typeof window !== 'undefined'
            ? Math.max(8, Math.min(window.innerHeight - menuH - 8, contextMenu.clientY))
            : contextMenu.clientY;
        const targetNode =
          contextMenu.type === 'node' && contextMenu.targetId
            ? nodeMap.get(contextMenu.targetId) || null
            : null;
        const targetEdge =
          contextMenu.type === 'edge' && contextMenu.targetId
            ? graph.edges.find((e) => e.id === contextMenu.targetId) || null
            : null;

        return (
          <div
            ref={menuRef}
            role="menu"
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
            className="fixed z-[90] w-[224px] rounded-xl bg-white border border-slate-200 shadow-2xl py-1.5 text-xs text-slate-800 select-none"
            style={{ left: `${left}px`, top: `${top}px` }}
          >
            {contextMenu.type === 'canvas' && (
              <>
                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Add Block Here
                </div>
                {paletteItems.map((item) => (
                  <button
                    key={item.shape}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      addNode(item.shape, contextMenu.svgX - NODE_W / 2, contextMenu.svgY - NODE_H / 2);
                      setContextMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-emerald-50 hover:text-emerald-800 text-left cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 opacity-60" />
                    <span className="font-medium">{item.label}</span>
                    <span className="ml-auto text-[10px] text-slate-400">{item.hint.split(' ')[0]}</span>
                  </button>
                ))}
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleAutoLayout();
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-slate-50 text-left cursor-pointer"
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-slate-500" />
                  Auto-Arrange Flow
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={past.length === 0}
                  onClick={() => {
                    handleUndo();
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-slate-50 text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Undo2 className="w-3.5 h-3.5 text-slate-500" />
                  Undo
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={future.length === 0}
                  onClick={() => {
                    handleRedo();
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-slate-50 text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Redo2 className="w-3.5 h-3.5 text-slate-500" />
                  Redo
                </button>
              </>
            )}

            {targetNode && (
              <>
                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400 truncate">
                  {targetNode.label}
                </div>

                {connectState && connectState.fromId !== targetNode.id && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      createEdge(connectState.fromId, targetNode.id, connectState.branch);
                      setContextMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center gap-2 font-semibold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-left cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Connect Here ({connectState.branch === 'yes' ? 'Yes' : connectState.branch === 'no' ? 'No' : 'Arrow'})
                  </button>
                )}

                {targetNode.shape === 'decision' ? (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setConnectState({ fromId: targetNode.id, branch: 'yes' });
                        setConnectCursor(getAnchor(targetNode, 'left'));
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 flex items-center gap-2 text-emerald-800 hover:bg-emerald-50 text-left cursor-pointer font-medium"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      Connect YES branch
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setConnectState({ fromId: targetNode.id, branch: 'no' });
                        setConnectCursor(getAnchor(targetNode, 'right'));
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 flex items-center gap-2 text-rose-700 hover:bg-rose-50 text-left cursor-pointer font-medium"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      Connect NO branch
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setConnectState({ fromId: targetNode.id, branch: 'default' });
                      setConnectCursor(getAnchor(targetNode, 'bottom'));
                      setContextMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center gap-2 text-emerald-800 hover:bg-emerald-50 text-left cursor-pointer font-medium"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Connect Arrow From Here
                  </button>
                )}

                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSelectedId(targetNode.id);
                    setSelectedEdgeId(null);
                    setContextMenu(null);
                    window.requestAnimationFrame(() => {
                      labelInputRef.current?.focus();
                      labelInputRef.current?.select();
                    });
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-slate-50 text-left cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-slate-500" />
                  Rename Block
                </button>

                <div className="px-3 pt-1.5 pb-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
                    Change Shape
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {(['start', 'io', 'process', 'decision', 'end'] as NodeShape[]).map((sh) => (
                      <button
                        key={sh}
                        type="button"
                        onClick={() => {
                          updateNodeShape(targetNode.id, sh);
                          setContextMenu(null);
                        }}
                        className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border cursor-pointer capitalize ${
                          targetNode.shape === sh
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {sh === 'io' ? 'I/O' : sh === 'decision' ? 'If' : sh}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    duplicateNode(targetNode.id);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-slate-50 text-left cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  Duplicate Block
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    deleteNode(targetNode.id);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 text-rose-700 hover:bg-rose-50 text-left cursor-pointer font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Block
                </button>
              </>
            )}

            {targetEdge && (
              <>
                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Connection Options
                </div>
                {(['default', 'yes', 'no'] as EdgeBranch[]).map((b) => (
                  <button
                    key={b}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      updateEdge(targetEdge.id, { branch: b });
                      setContextMenu(null);
                    }}
                    className={`w-full px-3 py-1.5 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer ${
                      (targetEdge.branch || 'default') === b ? 'font-bold text-emerald-700' : ''
                    }`}
                  >
                    <span>
                      {b === 'default' ? 'Normal Arrow' : b === 'yes' ? 'Yes (True) Branch' : 'No (False) Branch'}
                    </span>
                    {(targetEdge.branch || 'default') === b && <span>✓</span>}
                  </button>
                ))}
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    reverseEdge(targetEdge.id);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-slate-50 text-left cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500" />
                  Reverse Direction
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    deleteEdge(targetEdge.id);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 text-rose-700 hover:bg-rose-50 text-left cursor-pointer font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Connection
                </button>
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
}

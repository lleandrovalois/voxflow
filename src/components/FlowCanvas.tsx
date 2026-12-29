import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  MousePointerClick,
  MessageSquare,
  Play,
  Trash2,
  Flag,
  Upload,
  Sparkles,
  Link2,
  X,
  Edit3,
  Plus,
  MousePointer2,
  Hand,
  AlignStartHorizontal,
  AlignStartVertical,
  Tags,
  PenTool,
} from 'lucide-react';
import {
  EDGE_KIND_CONFIG,
  FlowEdge,
  FlowEdgeKind,
  HomologationStatus,
  ScreenNode,
} from '../types/project';
import {
  buildRoundedOrthogonalPath,
  CARD_WIDTH,
  computeAllEdgeGeometries,
  EdgeGeometry,
  getScreenCardHeight,
} from '../utils/layout';
import { StatusBadge } from './StatusBadge';

interface FlowCanvasProps {
  screens: ScreenNode[];
  edges: FlowEdge[];
  onMoveScreens: (updates: { id: string; x: number; y: number }[]) => void;
  onOpenScreenEditor: (screenId: string, initialTab?: 'hotspots' | 'comments') => void;
  onEditScreenDesign?: (screenId: string) => void;
  onStartFromScreen: (screenId: string) => void;
  onDeleteScreen: (screenId: string) => void;
  onSetStartScreen: (screenId: string) => void;
  onCycleScreenStatus: (screenId: string, status: HomologationStatus) => void;
  onCreateEdge: (sourceId: string, targetId: string) => void;
  onUpdateEdge: (edgeId: string, patch: Partial<FlowEdge>) => void;
  onDeleteEdge: (edgeId: string) => void;
  onDropFiles: (files: FileList | File[], worldPoint?: { x: number; y: number }) => void;
  onLoadDemo: () => void;
  fitTrigger: number;
}

const NEXT_STATUS: Record<HomologationStatus, HomologationStatus> = {
  pending: 'in_review',
  in_review: 'approved',
  approved: 'changes_requested',
  changes_requested: 'pending',
};

const MIN_ZOOM = 0.15;
const MAX_ZOOM = 4.0;

export const FlowCanvas: React.FC<FlowCanvasProps> = ({
  screens,
  edges,
  onMoveScreens,
  onOpenScreenEditor,
  onEditScreenDesign,
  onStartFromScreen,
  onDeleteScreen,
  onSetStartScreen,
  onCycleScreenStatus,
  onCreateEdge,
  onUpdateEdge,
  onDeleteEdge,
  onDropFiles,
  onLoadDemo,
  fitTrigger,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [viewport, setViewport] = useState({ x: 60, y: 40, zoom: 0.88 });
  const [canvasTool, setCanvasTool] = useState<'select' | 'pan'>('select');
  const [spacePressed, setSpacePressed] = useState(false);

  const [selectedScreenIds, setSelectedScreenIds] = useState<Set<string>>(
    () => new Set()
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [hoveredScreenId, setHoveredScreenId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [showAllLabels, setShowAllLabels] = useState(true);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Marquee selection box in container-local coordinates
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
    additive: boolean;
    baseSelected: Set<string>;
  } | null>(null);

  const panRef = useRef<{
    active: boolean;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Supports dragging 1 or multiple selected screens together in lockstep
  const dragNodesRef = useRef<{
    clickedId: string;
    startClientX: number;
    startClientY: number;
    moved: boolean;
    narrowOnUp: boolean;
    origins: { id: string; x: number; y: number }[];
  } | null>(null);

  const [connecting, setConnecting] = useState<{
    sourceId: string;
    startX: number;
    startY: number;
    currX: number;
    currY: number;
    hoverTargetId: string | null;
  } | null>(null);

  const screenById = useMemo(() => {
    const map = new Map<string, ScreenNode>();
    screens.forEach((s) => map.set(s.id, s));
    return map;
  }, [screens]);

  // Prune deleted screen IDs from selection
  useEffect(() => {
    setSelectedScreenIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (screenById.has(id)) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
  }, [screenById]);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - viewport.x) / viewport.zoom,
        y: (clientY - rect.top - viewport.y) / viewport.zoom,
      };
    },
    [viewport]
  );

  const zoomAtCenter = useCallback((factor: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setViewport((prev) => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * factor));
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const wx = (cx - prev.x) / prev.zoom;
      const wy = (cy - prev.y) / prev.zoom;
      return {
        zoom: nextZoom,
        x: cx - wx * nextZoom,
        y: cy - wy * nextZoom,
      };
    });
  }, []);

  const fitView = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 10 || rect.height < 10 || screens.length === 0) {
      setViewport({ x: 60, y: 40, zoom: 0.9 });
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    screens.forEach((s) => {
      const h = getScreenCardHeight(s);
      minX = Math.min(minX, s.x);
      minY = Math.min(minY, s.y);
      maxX = Math.max(maxX, s.x + CARD_WIDTH);
      maxY = Math.max(maxY, s.y + h);
    });

    const contentW = Math.max(300, maxX - minX);
    const contentH = Math.max(250, maxY - minY);
    const pad = 90;
    const zoom = Math.max(
      0.28,
      Math.min(
        1.15,
        Math.min((rect.width - pad * 2) / contentW, (rect.height - pad * 2) / contentH)
      )
    );

    const x = (rect.width - contentW * zoom) / 2 - minX * zoom;
    const y = (rect.height - contentH * zoom) / 2 - minY * zoom;
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(zoom)) {
      setViewport({ x, y, zoom });
    }
  }, [screens]);

  useEffect(() => {
    fitView();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitTrigger]);

  // Keyboard shortcuts: Space (temporary pan), V (select), H (pan), Ctrl+A (select all), Esc (clear)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpacePressed(true);
      } else if (e.key.toLowerCase() === 'v' && !e.ctrlKey && !e.metaKey) {
        setCanvasTool('select');
      } else if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey) {
        setCanvasTool('pan');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedEdgeId(null);
        setSelectedScreenIds(new Set(screens.map((s) => s.id)));
      } else if (e.key === 'Escape') {
        setSelectedScreenIds(new Set());
        setSelectedEdgeId(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };
    const onBlur = () => {
      setSpacePressed(false);
      panRef.current = null;
      dragNodesRef.current = null;
      setMarquee(null);
      setConnecting(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [screens]);

  // Global mouse move & up listeners for pan, marquee selection, multi-node drag, and edge connect
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (panRef.current?.active) {
        const nextX = panRef.current.origX + (e.clientX - panRef.current.startClientX);
        const nextY = panRef.current.origY + (e.clientY - panRef.current.startClientY);
        setViewport((v) => ({
          ...v,
          x: nextX,
          y: nextY,
        }));
        return;
      }

      if (marquee) {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const currX = e.clientX - rect.left;
        const currY = e.clientY - rect.top;
        setMarquee((prev) => (prev ? { ...prev, currX, currY } : null));

        // Compute world bounding box of marquee
        const sx1 = Math.min(marquee.startX, currX);
        const sy1 = Math.min(marquee.startY, currY);
        const sx2 = Math.max(marquee.startX, currX);
        const sy2 = Math.max(marquee.startY, currY);

        const wx1 = (sx1 - viewport.x) / viewport.zoom;
        const wy1 = (sy1 - viewport.y) / viewport.zoom;
        const wx2 = (sx2 - viewport.x) / viewport.zoom;
        const wy2 = (sy2 - viewport.y) / viewport.zoom;

        const nextSelected = new Set<string>(
          marquee.additive ? marquee.baseSelected : []
        );
        screens.forEach((s) => {
          const sh = getScreenCardHeight(s);
          const intersects =
            s.x <= wx2 &&
            s.x + CARD_WIDTH >= wx1 &&
            s.y <= wy2 &&
            s.y + sh >= wy1;
          if (intersects) {
            nextSelected.add(s.id);
          }
        });
        setSelectedScreenIds(nextSelected);
        return;
      }

      if (dragNodesRef.current) {
        const d = dragNodesRef.current;
        const rawDx = e.clientX - d.startClientX;
        const rawDy = e.clientY - d.startClientY;
        if (!d.moved && Math.hypot(rawDx, rawDy) > 3) {
          d.moved = true;
        }
        if (d.moved) {
          const dx = rawDx / viewport.zoom;
          const dy = rawDy / viewport.zoom;
          onMoveScreens(
            d.origins.map((orig) => ({
              id: orig.id,
              x: Math.round(orig.x + dx),
              y: Math.round(orig.y + dy),
            }))
          );
        }
        return;
      }

      if (connecting) {
        const pt = screenToWorld(e.clientX, e.clientY);
        let hoverTargetId: string | null = null;
        for (const s of screens) {
          if (s.id === connecting.sourceId) continue;
          const h = getScreenCardHeight(s);
          if (
            pt.x >= s.x - 16 &&
            pt.x <= s.x + CARD_WIDTH + 16 &&
            pt.y >= s.y - 16 &&
            pt.y <= s.y + h + 16
          ) {
            hoverTargetId = s.id;
            break;
          }
        }
        setConnecting((prev) =>
          prev
            ? { ...prev, currX: pt.x, currY: pt.y, hoverTargetId }
            : null
        );
      }
    };

    const handleMouseUp = () => {
      if (panRef.current) panRef.current = null;
      if (marquee) setMarquee(null);
      if (dragNodesRef.current) {
        const d = dragNodesRef.current;
        // If user simply clicked an already-selected card in a multi-selection without dragging, narrow to that card
        if (!d.moved && d.narrowOnUp) {
          setSelectedScreenIds(new Set([d.clickedId]));
        }
        dragNodesRef.current = null;
      }
      if (connecting) {
        if (connecting.hoverTargetId) {
          onCreateEdge(connecting.sourceId, connecting.hoverTargetId);
        }
        setConnecting(null);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [
    connecting,
    marquee,
    onCreateEdge,
    onMoveScreens,
    screenToWorld,
    screens,
    viewport.x,
    viewport.y,
    viewport.zoom,
  ]);

  // High-precision non-passive wheel zoom (smooth on both mouse wheels & trackpads)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 28;
      else if (e.deltaMode === 2) dy *= 320;
      const clampedDy = Math.max(-120, Math.min(120, dy));
      // ~5.6% per standard 100px wheel notch, ultra-fine ~0.5% on trackpad micro-scrolls
      const factor = Math.exp(-clampedDy * 0.00055);
      setViewport((prev) => {
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * factor));
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        const worldX = (mouseX - prev.x) / prev.zoom;
        const worldY = (mouseY - prev.y) / prev.zoom;
        return {
          zoom: nextZoom,
          x: mouseX - worldX * nextZoom,
          y: mouseY - worldY * nextZoom,
        };
      });
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, []);

  const effectivePanMode = canvasTool === 'pan' || spacePressed;

  const handleBackgroundMouseDown = (e: React.MouseEvent) => {
    // Middle button, right button, or pan mode (H / Space) -> Pan canvas
    if (e.button === 1 || e.button === 2 || (e.button === 0 && effectivePanMode && !e.shiftKey)) {
      e.preventDefault();
      panRef.current = {
        active: true,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: viewport.x,
        origY: viewport.y,
      };
      return;
    }

    if (e.button !== 0) return;

    // Left button in Select mode (or Shift+drag) -> Marquee box selection
    setSelectedEdgeId(null);
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const startX = e.clientX - rect.left;
    const startY = e.clientY - rect.top;
    const additive = e.shiftKey || e.ctrlKey || e.metaKey;
    const baseSelected = new Set(selectedScreenIds);
    if (!additive) {
      setSelectedScreenIds(new Set());
    }
    setMarquee({
      startX,
      startY,
      currX: startX,
      currY: startY,
      additive,
      baseSelected,
    });
  };

  const handleCardMouseDown = (e: React.MouseEvent, screen: ScreenNode) => {
    // Allow right/middle click or Space+drag to pan even over a card
    if (e.button === 1 || e.button === 2 || (e.button === 0 && spacePressed)) {
      return;
    }
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelectedEdgeId(null);

    const hasModifier = e.shiftKey || e.ctrlKey || e.metaKey;
    const isAlreadySelected = selectedScreenIds.has(screen.id);

    if (hasModifier) {
      // Toggle membership in multi-selection
      const next = new Set(selectedScreenIds);
      if (isAlreadySelected) next.delete(screen.id);
      else next.add(screen.id);
      setSelectedScreenIds(next);
      return;
    }

    let idsToDrag: string[];
    let narrowOnUp = false;

    if (isAlreadySelected && selectedScreenIds.size > 1) {
      // Drag the entire multi-selection group together!
      idsToDrag = Array.from(selectedScreenIds);
      narrowOnUp = true;
    } else {
      setSelectedScreenIds(new Set([screen.id]));
      idsToDrag = [screen.id];
    }

    const origins = idsToDrag
      .map((id) => screenById.get(id))
      .filter((s): s is ScreenNode => Boolean(s))
      .map((s) => ({ id: s.id, x: s.x, y: s.y }));

    dragNodesRef.current = {
      clickedId: screen.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
      narrowOnUp,
      origins,
    };
  };

  const startConnection = (e: React.MouseEvent, screen: ScreenNode) => {
    e.stopPropagation();
    const h = getScreenCardHeight(screen);
    const startX = screen.x + CARD_WIDTH;
    const startY = screen.y + h / 2;
    const pt = screenToWorld(e.clientX, e.clientY);
    setConnecting({
      sourceId: screen.id,
      startX,
      startY,
      currX: pt.x,
      currY: pt.y,
      hoverTargetId: null,
    });
  };

  // Multi-selection quick alignment helpers
  const alignSelectedTop = () => {
    const selected = screens.filter((s) => selectedScreenIds.has(s.id));
    if (selected.length < 2) return;
    const minY = Math.min(...selected.map((s) => s.y));
    onMoveScreens(selected.map((s) => ({ id: s.id, x: s.x, y: minY })));
  };

  const alignSelectedLeft = () => {
    const selected = screens.filter((s) => selectedScreenIds.has(s.id));
    if (selected.length < 2) return;
    const minX = Math.min(...selected.map((s) => s.x));
    onMoveScreens(selected.map((s) => ({ id: s.id, x: minX, y: s.y })));
  };

  const computedEdges = useMemo(() => {
    const geomMap = computeAllEdgeGeometries(screens, edges);
    return edges
      .map((edge) => {
        const geom = geomMap.get(edge.id);
        return geom ? { edge, geom } : null;
      })
      .filter(Boolean) as { edge: FlowEdge; geom: EdgeGeometry }[];
  }, [edges, screens]);

  // Focus mode: when hovering or selecting a screen/edge, highlight connected wires and dim unrelated ones
  const focusActive =
    hoveredScreenId !== null ||
    hoveredEdgeId !== null ||
    selectedEdgeId !== null ||
    selectedScreenIds.size === 1;

  const isEdgeHighlighted = useCallback(
    (edge: FlowEdge) => {
      if (!focusActive) return true;
      if (selectedEdgeId === edge.id || hoveredEdgeId === edge.id) return true;
      if (hoveredScreenId) {
        return (
          edge.sourceScreenId === hoveredScreenId ||
          edge.targetScreenId === hoveredScreenId
        );
      }
      if (selectedScreenIds.size === 1) {
        const onlyId = Array.from(selectedScreenIds)[0];
        return edge.sourceScreenId === onlyId || edge.targetScreenId === onlyId;
      }
      return false;
    },
    [focusActive, hoveredEdgeId, hoveredScreenId, selectedEdgeId, selectedScreenIds]
  );

  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) || null,
    [edges, selectedEdgeId]
  );

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes('Files')) {
      setIsDraggingFile(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const worldPoint = screenToWorld(e.clientX, e.clientY);
      onDropFiles(e.dataTransfer.files, worldPoint);
    }
  };

  const z = viewport.zoom;
  const compactCard = z < 0.55;

  return (
    <div
      ref={containerRef}
      onMouseDown={handleBackgroundMouseDown}
      onContextMenu={(e) => e.preventDefault()}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative flex-1 overflow-hidden bg-slate-950 canvas-dot-grid select-none ${
        effectivePanMode
          ? 'cursor-grab active:cursor-grabbing'
          : 'cursor-default'
      }`}
      style={{
        backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        backgroundSize: `${Math.max(12, 26 * z)}px ${Math.max(12, 26 * z)}px`,
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onDropFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Multi-Selection Action Bar */}
      {selectedScreenIds.size > 1 && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-2xl border border-indigo-500/45 bg-slate-900/95 backdrop-blur-md px-3.5 py-2 shadow-2xl"
        >
          <span className="text-xs font-bold text-indigo-300 px-1">
            {selectedScreenIds.size} telas selecionadas
          </span>
          <div className="h-4 w-px bg-slate-700" />
          <button
            type="button"
            onClick={alignSelectedTop}
            className="flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-200 cursor-pointer"
            title="Alinhar telas selecionadas pelo topo"
          >
            <AlignStartHorizontal className="h-3.5 w-3.5 text-indigo-400" />
            Alinhar topo
          </button>
          <button
            type="button"
            onClick={alignSelectedLeft}
            className="flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-200 cursor-pointer"
            title="Alinhar telas selecionadas à esquerda"
          >
            <AlignStartVertical className="h-3.5 w-3.5 text-indigo-400" />
            Alinhar coluna
          </button>
          <button
            type="button"
            onClick={() => setSelectedScreenIds(new Set())}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            title="Limpar seleção (Esc)"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Empty Canvas Onboarding */}
      {screens.length === 0 && (
        <div
          className="absolute inset-0 flex items-center justify-center p-6 pointer-events-none z-20"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="pointer-events-auto max-w-lg w-full rounded-3xl border border-dashed border-slate-700 bg-slate-900/90 p-8 text-center shadow-2xl">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center mb-4">
              <Upload className="h-7 w-7 text-indigo-400" />
            </div>
            <h2 className="text-xl font-bold text-white">
              Comece anexando os prints das telas
            </h2>
            <p className="text-sm text-slate-400 mt-2 leading-relaxed">
              Arraste imagens (PNG, JPG, WebP) para esta área, cole direto da área de
              transferência com{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 text-xs font-mono">
                Ctrl+V
              </kbd>
              , ou selecione os arquivos abaixo.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition-all cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Selecionar Prints
              </button>
              <button
                type="button"
                onClick={onLoadDemo}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
              >
                <Sparkles className="h-4 w-4 text-violet-400" />
                Ver Fluxo Exemplo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Crisp Vector SVG Edges Layer */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
        <defs>
          {(['primary', 'alternative', 'error'] as FlowEdgeKind[]).map((kind) => (
            <marker
              key={kind}
              id={`arrow-${kind}`}
              viewBox="0 0 12 12"
              refX="10"
              refY="6"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 11 6 L 0 10.5 z" fill={EDGE_KIND_CONFIG[kind].stroke} />
            </marker>
          ))}
          <marker
            id="arrow-draft"
            viewBox="0 0 12 12"
            refX="10"
            refY="6"
            markerWidth="8"
            markerHeight="8"
            orient="auto"
          >
            <path d="M 0 1.5 L 11 6 L 0 10.5 z" fill="#a78bfa" />
          </marker>
        </defs>

        <g transform={`translate(${viewport.x}, ${viewport.y}) scale(${z})`}>
          {/* Render dimmed edges first, then highlighted edges on top for crisp visual hierarchy */}
          {[...computedEdges]
            .sort((a, b) => Number(isEdgeHighlighted(a.edge)) - Number(isEdgeHighlighted(b.edge)))
            .map(({ edge, geom }) => {
              const cfg = EDGE_KIND_CONFIG[edge.kind];
              const isSelected = edge.id === selectedEdgeId;
              const isHovered = edge.id === hoveredEdgeId;
              const highlighted = isEdgeHighlighted(edge);
              const opacity = highlighted ? 1 : 0.2;
              const labelDist = Math.hypot(
                geom.labelX - geom.midX,
                geom.labelY - geom.midY
              );
              return (
                <g
                  key={edge.id}
                  style={{ opacity, transition: 'opacity 140ms ease' }}
                  className="pointer-events-auto cursor-pointer"
                  onMouseEnter={() => setHoveredEdgeId(edge.id)}
                  onMouseLeave={() =>
                    setHoveredEdgeId((prev) => (prev === edge.id ? null : prev))
                  }
                >
                  {/* Invisible thick hit target */}
                  <path
                    d={geom.path}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={20 / Math.max(0.5, z)}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setSelectedScreenIds(new Set());
                      setSelectedEdgeId(edge.id);
                    }}
                  />
                  {/* Subtle dark halo bridge so crossing wires stay easy to trace */}
                  <path
                    d={geom.path}
                    fill="none"
                    stroke="#020617"
                    strokeOpacity={highlighted ? 0.85 : 0.35}
                    strokeWidth={isSelected || isHovered ? 7.5 : 5.5}
                  />
                  {/* Selection / Hover outer glow */}
                  {(isSelected || isHovered) && (
                    <path
                      d={geom.path}
                      fill="none"
                      stroke={cfg.stroke}
                      strokeOpacity={0.35}
                      strokeWidth={9}
                    />
                  )}
                  <path
                    d={geom.path}
                    fill="none"
                    stroke={cfg.stroke}
                    strokeWidth={isSelected || isHovered ? 3.2 : 2.3}
                    strokeDasharray={cfg.dashed ? '7 5' : undefined}
                    markerEnd={`url(#arrow-${edge.kind})`}
                  />
                  {/* Small origin port dot so you see exact departure point */}
                  <circle
                    cx={geom.startX}
                    cy={geom.startY}
                    r={3.5}
                    fill={cfg.stroke}
                    stroke="#020617"
                    strokeWidth={1.5}
                  />
                  {/* Subtle leader tether if anti-collision shifted label away from curve */}
                  {labelDist > 20 && (showAllLabels || highlighted) && (
                    <line
                      x1={geom.midX}
                      y1={geom.midY}
                      x2={geom.labelX}
                      y2={geom.labelY}
                      stroke={cfg.stroke}
                      strokeOpacity={0.45}
                      strokeWidth={1.2}
                      strokeDasharray="3 3"
                    />
                  )}
                </g>
              );
            })}

          {connecting && (
            <path
              d={buildRoundedOrthogonalPath(
                Math.abs(connecting.currY - connecting.startY) <= 4
                  ? [
                      { x: connecting.startX, y: connecting.startY },
                      { x: connecting.currX, y: connecting.startY },
                    ]
                  : [
                      { x: connecting.startX, y: connecting.startY },
                      {
                        x: (connecting.startX + connecting.currX) / 2,
                        y: connecting.startY,
                      },
                      {
                        x: (connecting.startX + connecting.currX) / 2,
                        y: connecting.currY,
                      },
                      { x: connecting.currX, y: connecting.currY },
                    ],
                10
              )}
              fill="none"
              stroke="#a78bfa"
              strokeWidth={3}
              strokeDasharray="6 4"
              markerEnd="url(#arrow-draft)"
            />
          )}
        </g>
      </svg>

      {/* Native Screen-Space Screen Cards (ZERO CSS transform:scale blur!) */}
      {screens.map((screen) => {
        const isSelected = selectedScreenIds.has(screen.id);
        const isDropTarget = connecting?.hoverTargetId === screen.id;
        const openComments = screen.comments.filter((c) => !c.resolved).length;

        const worldH = getScreenCardHeight(screen);
        const cardW = CARD_WIDTH * z;
        const cardH = worldH * z;
        const screenLeft = screen.x * z + viewport.x;
        const screenTop = screen.y * z + viewport.y;

        const headerH = Math.max(24, Math.min(48, 44 * z));
        const footerH = compactCard ? 0 : Math.max(26, Math.min(44, 42 * z));
        const padX = Math.max(4, Math.min(12, 8 * z));
        const previewH = Math.max(24, cardH - headerH - footerH - padX);

        return (
          <div
            key={screen.id}
            style={{
              left: screenLeft,
              top: screenTop,
              width: cardW,
              height: cardH,
            }}
            onMouseDown={(e) => handleCardMouseDown(e, screen)}
            onMouseEnter={() => setHoveredScreenId(screen.id)}
            onMouseLeave={() =>
              setHoveredScreenId((prev) => (prev === screen.id ? null : prev))
            }
            onDoubleClick={(e) => {
              e.stopPropagation();
              onOpenScreenEditor(screen.id);
            }}
            className={`absolute rounded-2xl border bg-slate-900 shadow-2xl group flex flex-col ${
              spacePressed ? 'cursor-grab' : 'cursor-move'
            } ${
              isDropTarget
                ? 'border-violet-400 ring-4 ring-violet-500/40 z-30'
                : isSelected
                  ? 'border-indigo-400 ring-2 ring-indigo-500/60 shadow-indigo-500/20 z-20'
                  : 'border-slate-800 hover:border-slate-700 z-10'
            }`}
          >
            {/* Start Indicator Ribbon */}
            {screen.isStart && (
              <div className="absolute -top-3 left-3 flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-md whitespace-nowrap">
                <Flag className="h-2.5 w-2.5 fill-current" />
                Início
              </div>
            )}

            {/* Card Header */}
            <div
              style={{ height: headerH, paddingLeft: padX + 4, paddingRight: padX + 4 }}
              className="shrink-0 flex items-center justify-between gap-2 min-w-0"
            >
              <h3
                style={{ fontSize: `${Math.max(10, Math.min(15, 12 * Math.sqrt(z)))}px` }}
                className="font-bold text-slate-100 truncate"
                title={screen.title}
              >
                {screen.title}
              </h3>
              {!compactCard && (
                <button
                  type="button"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCycleScreenStatus(screen.id, NEXT_STATUS[screen.status]);
                  }}
                  title="Clique para alternar o status de homologação"
                  className="cursor-pointer shrink-0 hover:brightness-110 transition-all"
                >
                  <StatusBadge status={screen.status} compact />
                </button>
              )}
            </div>

            {/* Full-Resolution Native Screenshot Thumbnail */}
            <div style={{ paddingLeft: padX, paddingRight: padX }} className="flex-1 min-h-0">
              <div
                style={{ height: previewH }}
                className="relative w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-800/90"
              >
                <img
                  src={screen.imageDataUrl}
                  alt={screen.title}
                  draggable={false}
                  className="w-full h-full object-contain bg-slate-950"
                />

                {screen.hotspots.map((hs) => (
                  <div
                    key={hs.id}
                    style={{
                      left: `${hs.x}%`,
                      top: `${hs.y}%`,
                      width: `${hs.width}%`,
                      height: `${hs.height}%`,
                    }}
                    className="absolute rounded border border-indigo-400/80 bg-indigo-500/20 pointer-events-none"
                  />
                ))}

                {/* Hover Quick Overlay */}
                {z >= 0.45 && selectedScreenIds.size <= 1 && (
                  <div className="absolute inset-0 bg-slate-950/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenScreenEditor(screen.id, 'hotspots');
                      }}
                      className="flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white shadow-lg cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Editar Tela
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartFromScreen(screen.id);
                      }}
                      className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-white border border-slate-600 cursor-pointer"
                      title="Apresentar a partir desta tela"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Card Footer */}
            {!compactCard && (
              <div
                style={{ height: footerH, paddingLeft: padX + 4, paddingRight: padX + 4 }}
                className="shrink-0 flex items-center justify-between text-[11px] text-slate-400"
              >
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenScreenEditor(screen.id, 'hotspots');
                    }}
                    className="flex items-center gap-1 hover:text-indigo-300 transition-colors cursor-pointer"
                    title="Configurar áreas clicáveis (hotspots)"
                  >
                    <MousePointerClick className="h-3.5 w-3.5 text-indigo-400" />
                    <span>{screen.hotspots.length}</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenScreenEditor(screen.id, 'comments');
                    }}
                    className={`flex items-center gap-1 transition-colors cursor-pointer ${
                      openComments > 0
                        ? 'text-amber-300 font-semibold'
                        : 'hover:text-slate-200'
                    }`}
                    title="Pins de comentário de homologação"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>{screen.comments.length}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1 opacity-75 group-hover:opacity-100">
                  {onEditScreenDesign && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditScreenDesign(screen.id);
                      }}
                      className={`p-1 rounded-md hover:bg-indigo-500/20 hover:text-indigo-300 transition-colors cursor-pointer ${
                        screen.designFrameId ? 'text-indigo-400' : ''
                      }`}
                      title={
                        screen.designFrameId
                          ? 'Editar Frame no Estúdio Design'
                          : 'Converter print em Frame editável no Estúdio Design'
                      }
                    >
                      <PenTool className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {!screen.isStart && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSetStartScreen(screen.id);
                      }}
                      className="p-1 rounded-md hover:bg-slate-800 hover:text-indigo-300 transition-colors cursor-pointer"
                      title="Definir como tela inicial do fluxo"
                    >
                      <Flag className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (
                        window.confirm(
                          `Remover a tela "${screen.title}" e suas conexões?`
                        )
                      ) {
                        onDeleteScreen(screen.id);
                      }
                    }}
                    className="p-1 rounded-md hover:bg-rose-500/15 hover:text-rose-400 transition-colors cursor-pointer"
                    title="Remover tela"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Left Input Port Indicator */}
            <div
              className={`absolute -left-2 top-1/2 -translate-y-1/2 h-4 w-4 rounded-full border-2 transition-all pointer-events-none ${
                isDropTarget
                  ? 'bg-violet-400 border-white scale-125'
                  : 'bg-slate-900 border-slate-600'
              }`}
            />

            {/* Right Output Draggable Connector Port */}
            <button
              type="button"
              onMouseDown={(e) => startConnection(e, screen)}
              title="Arraste até outra tela para criar uma conexão de fluxo"
              className="absolute -right-2.5 top-1/2 -translate-y-1/2 h-5 w-5 rounded-full bg-indigo-600 hover:bg-indigo-400 border-2 border-slate-950 shadow-md flex items-center justify-center text-white cursor-crosshair hover:scale-125 transition-transform"
            >
              <Link2 className="h-2.5 w-2.5" />
            </button>
          </div>
        );
      })}

      {/* Native Screen-Space Edge Labels (anti-collision resolved + focus highlight) */}
      {z >= 0.3 &&
        computedEdges.map(({ edge, geom }) => {
          const cfg = EDGE_KIND_CONFIG[edge.kind];
          const isSelected = edge.id === selectedEdgeId;
          const isHovered = edge.id === hoveredEdgeId;
          const highlighted = isEdgeHighlighted(edge);
          if (!showAllLabels && !highlighted) return null;

          return (
            <button
              key={`lbl-${edge.id}`}
              type="button"
              onMouseEnter={() => setHoveredEdgeId(edge.id)}
              onMouseLeave={() =>
                setHoveredEdgeId((prev) => (prev === edge.id ? null : prev))
              }
              onMouseDown={(e) => {
                e.stopPropagation();
                setSelectedScreenIds(new Set());
                setSelectedEdgeId(edge.id);
              }}
              style={{
                left: geom.labelX * z + viewport.x,
                top: geom.labelY * z + viewport.y,
                transform: 'translate(-50%, -50%)',
                opacity: highlighted ? 1 : 0.22,
                transition: 'opacity 140ms ease',
              }}
              className={`absolute flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-lg cursor-pointer max-w-[190px] ${
                cfg.labelBg
              } ${
                isSelected || isHovered
                  ? 'ring-2 ring-white/80 z-30 scale-105'
                  : highlighted
                    ? 'z-20 hover:scale-105'
                    : 'z-10'
              }`}
              title="Clique para editar ou excluir esta conexão"
            >
              {edge.hotspotId && (
                <MousePointerClick className="h-3 w-3 shrink-0 opacity-80" />
              )}
              <span className="truncate">{edge.label || 'Navegar'}</span>
            </button>
          );
        })}

      {/* Marquee Selection Box */}
      {marquee && (
        <div
          style={{
            left: Math.min(marquee.startX, marquee.currX),
            top: Math.min(marquee.startY, marquee.currY),
            width: Math.abs(marquee.currX - marquee.startX),
            height: Math.abs(marquee.currY - marquee.startY),
          }}
          className="absolute z-40 rounded-lg border-2 border-indigo-400 bg-indigo-500/15 pointer-events-none"
        />
      )}

      {/* Dragging File Overlay */}
      {isDraggingFile && (
        <div className="absolute inset-4 z-40 rounded-3xl border-2 border-dashed border-indigo-400 bg-indigo-950/75 backdrop-blur-sm flex flex-col items-center justify-center pointer-events-none">
          <Upload className="h-12 w-12 text-indigo-300 mb-3 animate-bounce" />
          <p className="text-lg font-bold text-white">
            Solte os prints para adicionar ao fluxo
          </p>
          <p className="text-xs text-indigo-200 mt-1">
            Você pode soltar várias telas de uma vez
          </p>
        </div>
      )}

      {/* Selected Edge Inspector Floating Card */}
      {selectedEdge && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-4 right-4 z-30 w-76 rounded-2xl border border-slate-700 bg-slate-900/95 backdrop-blur-xl shadow-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
              Conexão de Fluxo
            </span>
            <button
              type="button"
              onClick={() => setSelectedEdgeId(null)}
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="text-xs text-slate-400 bg-slate-950/70 rounded-lg px-2.5 py-2 border border-slate-800">
            <span className="text-slate-200 font-semibold">
              {screenById.get(selectedEdge.sourceScreenId)?.title}
            </span>{' '}
            →{' '}
            <span className="text-indigo-300 font-semibold">
              {screenById.get(selectedEdge.targetScreenId)?.title}
            </span>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Rótulo da ação / gatilho
            </label>
            <input
              value={selectedEdge.label}
              onChange={(e) =>
                onUpdateEdge(selectedEdge.id, { label: e.target.value })
              }
              placeholder="Ex: Clicar em Continuar"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Tipo de caminho
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['primary', 'alternative', 'error'] as FlowEdgeKind[]).map((k) => {
                const active = selectedEdge.kind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => onUpdateEdge(selectedEdge.id, { kind: k })}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-all cursor-pointer ${
                      active
                        ? `${EDGE_KIND_CONFIG[k].labelBg} ring-1 ring-white/40`
                        : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {k === 'primary'
                      ? 'Principal'
                      : k === 'alternative'
                        ? 'Alternativo'
                        : 'Erro'}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onDeleteEdge(selectedEdge.id);
              setSelectedEdgeId(null);
            }}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 py-1.5 text-xs font-semibold text-rose-300 transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Excluir conexão
          </button>
        </div>
      )}

      {/* Bottom Floating Canvas Controls & Tool Switcher */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3 pointer-events-none z-30"
      >
        <div className="pointer-events-auto flex items-center gap-2">
          {/* Select / Pan Tool Toggle */}
          <div className="flex items-center gap-0.5 rounded-xl border border-slate-800 bg-slate-900/95 p-1 shadow-xl">
            <button
              type="button"
              onClick={() => setCanvasTool('select')}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                !effectivePanMode
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
              title="Selecionar e arrastar várias telas (V)"
            >
              <MousePointer2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCanvasTool('pan')}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                effectivePanMode
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
              title="Mover canvas (H, segurar Espaço ou botão direito)"
            >
              <Hand className="h-4 w-4" />
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/95 p-1 shadow-xl">
            <button
              type="button"
              onClick={() => zoomAtCenter(1 / 1.12)}
              className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              title="Diminuir zoom"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs font-mono text-slate-300 min-w-[52px] text-center">
              {Math.round(z * 100)}%
            </span>
            <button
              type="button"
              onClick={() => zoomAtCenter(1.12)}
              className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              title="Aumentar zoom (até 400%)"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <div className="h-4 w-px bg-slate-800 mx-0.5" />
            <button
              type="button"
              onClick={fitView}
              className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              title="Ajustar todas as telas na visualização"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <div className="h-4 w-px bg-slate-800 mx-0.5" />
            <button
              type="button"
              onClick={() => setShowAllLabels((v) => !v)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                showAllLabels
                  ? 'bg-indigo-500/20 text-indigo-300'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
              title={
                showAllLabels
                  ? 'Mostrar rótulos apenas ao passar o mouse (modo limpo)'
                  : 'Mostrar todos os rótulos das ligações'
              }
            >
              <Tags className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Rótulos</span>
            </button>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-3.5 rounded-xl border border-slate-800/80 bg-slate-900/90 px-3.5 py-2 text-[11px] text-slate-400">
          <span>
            <strong className="text-slate-200">Arraste no fundo</strong> ou{' '}
            <strong className="text-slate-200">Shift+Clique</strong> p/ selecionar várias
          </span>
          <span>•</span>
          <span>
            <strong className="text-slate-200">Espaço+Arraste</strong> (ou botão direito) move o canvas
          </span>
          <span>•</span>
          <span>
            <strong className="text-slate-200">Ctrl+V</strong> cola print
          </span>
        </div>
      </div>
    </div>
  );
};

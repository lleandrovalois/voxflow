import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BooleanOperation,
  BoundingBox,
  DesignDocument,
  DesignNode,
  DesignNodeType,
  DesignToken,
  DesignTool,
  FramePreset,
  SmartGuide,
  VectorPoint,
} from '../../types/design';
import {
  addNodeToDoc,
  alignSelectedNodes,
  computeSmartGuides,
  createDesignNode,
  deleteNodesFromDoc,
  distributeSelectedNodes,
  duplicateNodesInDoc,
  findContainingFrame,
  getAbsoluteBounds,
  getAbsolutePosition,
  getDescendantIds,
  getPolygonPoints,
  getSelectionBounds,
  getStarPoints,
  groupNodesInDoc,
  reorderNodeZIndex,
  reparentNodeInDoc,
  ungroupNodeInDoc,
  updateNodesInDoc,
} from '../../utils/designHelpers';
import {
  applyConstraintsOnResize,
  isAutoLayoutFrame,
  reorderChildInAutoLayout,
  runAutoLayout,
  toggleOrWrapAutoLayout,
} from '../../utils/autoLayoutEngine';
import {
  applyBooleanOperation,
  buildSvgPathFromPoints,
  getVectorNodeSvgPath,
  normalizeVectorPoints,
} from '../../utils/vectorEngine';
import {
  addComponentVariant,
  applyTokensToDocument,
  createComponentFromSelection,
  createStarterTokens,
  detachInstance,
  findOwningInstance,
  instantiateComponent,
  resetInstanceOverrides,
  swapInstanceVariant,
  syncAllInstancesFromComponents,
} from '../../utils/componentEngine';
import { readImageFile } from '../../utils/imageHelpers';
import {
  buildSelectionSvg,
  ExportFormat,
  ExportScale,
  exportSelection,
} from '../../utils/designExporter';
import { importSvgIntoDocument } from '../../utils/svgImporter';
import { DesignToolbar } from './DesignToolbar';
import { DesignLayersPanel } from './DesignLayersPanel';
import { DesignInspectorPanel } from './DesignInspectorPanel';

interface DesignStudioProps {
  doc: DesignDocument;
  focusFrameId?: string | null;
  onChangeDoc: (nextDoc: DesignDocument) => void;
  onOpenInFlow: (frameId: string) => void;
  onToast: (msg: string) => void;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 6.0;
const MAX_HISTORY = 80;

const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize',
};

export const DesignStudio: React.FC<DesignStudioProps> = ({
  doc,
  focusFrameId,
  onChangeDoc,
  onOpenInFlow,
  onToast,
}) => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const svgInputRef = useRef<HTMLInputElement>(null);

  const [viewport, setViewport] = useState({ x: 120, y: 80, zoom: 0.75 });
  const [activeTool, setActiveTool] = useState<DesignTool>('select');
  const [spacePressed, setSpacePressed] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [editingVectorId, setEditingVectorId] = useState<string | null>(null);
  const [smartGuides, setSmartGuides] = useState<SmartGuide[]>([]);

  // Pen Tool live Bezier draft in world space
  const [penDraft, setPenDraft] = useState<{
    points: VectorPoint[];
    cursor: { x: number; y: number } | null;
    draggingHandle: boolean;
  } | null>(null);

  // Dragging a vertex or Bezier handle in Vector Edit Mode
  const vectorDragRef = useRef<{
    snapshot: DesignDocument;
    nodeId: string;
    pointIndex: number;
    part: 'anchor' | 'handleIn' | 'handleOut';
    moved: boolean;
  } | null>(null);

  // Undo / Redo stacks
  const [past, setPast] = useState<DesignDocument[]>([]);
  const [future, setFuture] = useState<DesignDocument[]>([]);
  const docRef = useRef(doc);
  docRef.current = doc;

  // Clipboard for copy/paste design nodes
  const clipboardRef = useRef<string[]>([]);

  // Interactive drag states
  const panRef = useRef<{
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const moveRef = useRef<{
    snapshot: DesignDocument;
    startWorldX: number;
    startWorldY: number;
    moved: boolean;
    initialBounds: BoundingBox;
    origins: { id: string; x: number; y: number }[];
  } | null>(null);

  const resizeRef = useRef<{
    snapshot: DesignDocument;
    handle: ResizeHandle;
    startWorldX: number;
    startWorldY: number;
    moved: boolean;
    initialBounds: BoundingBox;
    origins: {
      id: string;
      x: number;
      y: number;
      width: number;
      height: number;
      absX: number;
      absY: number;
    }[];
  } | null>(null);

  const rotateRef = useRef<{
    snapshot: DesignDocument;
    nodeId: string;
    centerX: number;
    centerY: number;
    startAngle: number;
    origRotation: number;
    moved: boolean;
  } | null>(null);

  const [drawDraft, setDrawDraft] = useState<{
    tool: DesignNodeType;
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
    additive: boolean;
    baseSelected: Set<string>;
  } | null>(null);

  // Commit a discrete document mutation with Undo support + Tokens + Component Sync + Auto Layout
  const commitDoc = useCallback(
    (nextDoc: DesignDocument) => {
      const resolved = runAutoLayout(
        syncAllInstancesFromComponents(applyTokensToDocument(nextDoc))
      );
      if (resolved === docRef.current) return;
      setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), docRef.current]);
      setFuture([]);
      onChangeDoc(resolved);
    },
    [onChangeDoc]
  );

  // Applies node patches while recording local overrides when editing inside an Instance
  const commitNodePatches = useCallback(
    (patches: Record<string, Partial<DesignNode>>) => {
      const cur = docRef.current;
      const enriched: Record<string, Partial<DesignNode>> = {};
      for (const [id, patch] of Object.entries(patches)) {
        const node = cur.nodes[id];
        if (!node) continue;
        const owningInst = findOwningInstance(cur, id);
        if (owningInst) {
          const prevOverrides = new Set(node.overrides ?? []);
          Object.keys(patch).forEach((k) => {
            if (k !== 'overrides') prevOverrides.add(k);
          });
          enriched[id] = { ...patch, overrides: Array.from(prevOverrides) };
        } else {
          enriched[id] = patch;
        }
      }
      commitDoc(updateNodesInDoc(cur, enriched));
    },
    [commitDoc]
  );

  const handleCreateComponent = useCallback(() => {
    if (selectedIds.size === 0) return;
    const { doc: nextDoc, componentId, message } = createComponentFromSelection(
      docRef.current,
      Array.from(selectedIds)
    );
    if (componentId) {
      commitDoc(nextDoc);
      setSelectedIds(new Set([componentId]));
    }
    if (message) onToast(message);
  }, [commitDoc, onToast, selectedIds]);

  const handleInsertComponentInstance = useCallback(
    (componentId: string) => {
      const { doc: nextDoc, instanceId } = instantiateComponent(
        docRef.current,
        componentId
      );
      if (instanceId) {
        commitDoc(nextDoc);
        setSelectedIds(new Set([instanceId]));
        onToast('Instância inserida no canvas!');
      }
    },
    [commitDoc, onToast]
  );

  const handleAddVariant = useCallback(
    (componentId: string) => {
      const { doc: nextDoc, variantId, message } = addComponentVariant(
        docRef.current,
        componentId
      );
      if (variantId) {
        commitDoc(nextDoc);
        setSelectedIds(new Set([variantId]));
      }
      if (message) onToast(message);
    },
    [commitDoc, onToast]
  );

  const handleSwapVariant = useCallback(
    (instanceId: string, targetComponentId: string) => {
      const { doc: nextDoc, newInstanceId } = swapInstanceVariant(
        docRef.current,
        instanceId,
        targetComponentId
      );
      if (newInstanceId) {
        commitDoc(nextDoc);
        setSelectedIds(new Set([newInstanceId]));
        onToast('Variante trocada!');
      }
    },
    [commitDoc, onToast]
  );

  const handleDetachInstance = useCallback(
    (instanceId: string) => {
      commitDoc(detachInstance(docRef.current, instanceId));
      onToast('Instância desvinculada.');
    },
    [commitDoc, onToast]
  );

  const handleResetInstance = useCallback(
    (instanceId: string) => {
      const { doc: nextDoc, newInstanceId } = resetInstanceOverrides(
        docRef.current,
        instanceId
      );
      if (newInstanceId) {
        commitDoc(nextDoc);
        setSelectedIds(new Set([newInstanceId]));
        onToast('Overrides redefinidos!');
      }
    },
    [commitDoc, onToast]
  );

  const handleUpdateTokens = useCallback(
    (tokens: DesignToken[]) => {
      commitDoc({ ...docRef.current, tokens });
    },
    [commitDoc]
  );

  const handleSeedStarterTokens = useCallback(() => {
    const starter = createStarterTokens();
    commitDoc({ ...docRef.current, tokens: starter });
    onToast('8 Design Tokens iniciais criados!');
  }, [commitDoc, onToast]);

  const handleImportSvgText = useCallback(
    (svgText: string, nameHint?: string, worldPoint?: { x: number; y: number }) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      const targetPt = worldPoint ?? {
        x: rect ? (rect.width / 2 - viewport.x) / viewport.zoom : 240,
        y: rect ? (rect.height / 2 - viewport.y) / viewport.zoom : 240,
      };
      const { doc: nextDoc, createdId, count } = importSvgIntoDocument(
        docRef.current,
        svgText,
        targetPt,
        nameHint
      );
      if (createdId && count > 0) {
        commitDoc(nextDoc);
        setSelectedIds(new Set([createdId]));
        setActiveTool('select');
        onToast(`SVG importado (${count} ${count === 1 ? 'camada' : 'camadas'})!`);
      } else {
        onToast('Não foi possível importar elementos vetoriais deste SVG.');
      }
    },
    [commitDoc, onToast, viewport]
  );

  const handleImportSvgFiles = useCallback(
    async (files: FileList | File[], worldPoint?: { x: number; y: number }) => {
      const svgFiles = Array.from(files).filter(
        (f) => f.type === 'image/svg+xml' || f.name.toLowerCase().endsWith('.svg')
      );
      for (const file of svgFiles) {
        try {
          const text = await file.text();
          handleImportSvgText(text, file.name, worldPoint);
        } catch {
          onToast(`Erro ao ler ${file.name}.`);
        }
      }
    },
    [handleImportSvgText, onToast]
  );

  const handleExportSelection = useCallback(
    async (format: ExportFormat, scale: ExportScale) => {
      try {
        const filename = await exportSelection(
          docRef.current,
          Array.from(selectedIds),
          format,
          scale
        );
        onToast(`Exportado: ${filename}`);
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Erro ao exportar.');
      }
    },
    [onToast, selectedIds]
  );

  const handleCopyAsSvg = useCallback(async () => {
    const built = buildSelectionSvg(docRef.current, Array.from(selectedIds));
    if (!built) {
      onToast('Selecione ao menos um elemento para copiar como SVG.');
      return;
    }
    try {
      await navigator.clipboard.writeText(built.svg);
      onToast('Código SVG copiado para a área de transferência!');
    } catch {
      onToast('Erro ao copiar SVG.');
    }
  }, [onToast, selectedIds]);

  const handleToggleAutoLayout = useCallback(() => {
    if (selectedIds.size === 0) return;
    const { doc: nextDoc, nextSelectedIds, message } = toggleOrWrapAutoLayout(
      docRef.current,
      Array.from(selectedIds)
    );
    commitDoc(nextDoc);
    if (nextSelectedIds.length > 0) {
      setSelectedIds(new Set(nextSelectedIds));
    }
    if (message) onToast(message);
  }, [commitDoc, onToast, selectedIds]);

  const handleResizeNodeWithConstraints = useCallback(
    (nodeId: string, width: number, height: number) => {
      const cur = docRef.current;
      const node = cur.nodes[nodeId];
      if (!node) return;
      const oldW = node.width;
      const oldH = node.height;
      let nextDoc = updateNodesInDoc(cur, {
        [nodeId]: {
          width,
          height,
          ...(width !== oldW ? { layoutSizingHorizontal: 'fixed' } : {}),
          ...(height !== oldH ? { layoutSizingVertical: 'fixed' } : {}),
        },
      });
      nextDoc = applyConstraintsOnResize(nextDoc, nodeId, oldW, oldH, width, height);
      commitDoc(nextDoc);
    },
    [commitDoc]
  );

  const handleApplyBoolean = useCallback(
    (op: BooleanOperation) => {
      const { doc: nextDoc, createdId, message } = applyBooleanOperation(
        docRef.current,
        Array.from(selectedIds),
        op
      );
      if (createdId) {
        commitDoc(nextDoc);
        setSelectedIds(new Set([createdId]));
      }
      if (message) onToast(message);
    },
    [commitDoc, onToast, selectedIds]
  );

  const finishPenDraft = useCallback(
    (closed: boolean) => {
      setPenDraft((currentDraft) => {
        if (!currentDraft || currentDraft.points.length < 2) {
          return null;
        }
        const norm = normalizeVectorPoints(currentDraft.points, closed);
        const curDoc = docRef.current;
        const parentFrame = findContainingFrame(curDoc, {
          x: norm.x + norm.width / 2,
          y: norm.y + norm.height / 2,
        });
        const parentAbs = parentFrame
          ? getAbsolutePosition(curDoc, parentFrame.id)
          : { x: 0, y: 0 };

        const created = createDesignNode(curDoc, 'vector', {
          parentId: parentFrame?.id ?? null,
          x: Math.round(norm.x - parentAbs.x),
          y: Math.round(norm.y - parentAbs.y),
          width: norm.width,
          height: norm.height,
          fill: closed ? '#6366f1' : 'transparent',
          stroke: '#818cf8',
          strokeWidth: 2.5,
          vector: norm.vector,
        });

        commitDoc(addNodeToDoc(curDoc, created));
        setSelectedIds(new Set([created.id]));
        setActiveTool('select');
        onToast(closed ? 'Forma vetorial fechada criada!' : 'Traço vetorial criado!');
        return null;
      });
    },
    [commitDoc, onToast]
  );

  const handleUndo = useCallback(() => {
    setPast((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setFuture((f) => [docRef.current, ...f.slice(0, MAX_HISTORY - 1)]);
      onChangeDoc(previous);
      return prev.slice(0, -1);
    });
  }, [onChangeDoc]);

  const handleRedo = useCallback(() => {
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), docRef.current]);
      onChangeDoc(next);
      return prev.slice(1);
    });
  }, [onChangeDoc]);

  // Prune deleted IDs from selection
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (doc.nodes[id]) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
  }, [doc]);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - viewport.x) / viewport.zoom,
        y: (clientY - rect.top - viewport.y) / viewport.zoom,
      };
    },
    [viewport]
  );

  const zoomAtCenter = useCallback((factor: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    setViewport((prev) => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * factor));
      const worldX = (cx - prev.x) / prev.zoom;
      const worldY = (cy - prev.y) / prev.zoom;
      return {
        zoom: nextZoom,
        x: cx - worldX * nextZoom,
        y: cy - worldY * nextZoom,
      };
    });
  }, []);

  const fitBounds = useCallback((bounds: BoundingBox | null) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || !bounds) {
      setViewport({ x: 120, y: 80, zoom: 0.75 });
      return;
    }
    const pad = 80;
    const availW = Math.max(200, rect.width - pad * 2);
    const availH = Math.max(200, rect.height - pad * 2);
    const zoom = Math.max(
      MIN_ZOOM,
      Math.min(1.5, Math.min(availW / Math.max(1, bounds.width), availH / Math.max(1, bounds.height)))
    );
    const x = (rect.width - bounds.width * zoom) / 2 - bounds.x * zoom;
    const y = (rect.height - bounds.height * zoom) / 2 - bounds.y * zoom;
    setViewport({ x, y, zoom });
  }, []);

  const fitAll = useCallback(() => {
    const bounds = getSelectionBounds(docRef.current, docRef.current.rootIds);
    fitBounds(bounds);
  }, [fitBounds]);

  const focusNode = useCallback(
    (nodeId: string) => {
      const node = docRef.current.nodes[nodeId];
      if (!node) return;
      setSelectedIds(new Set([nodeId]));
      fitBounds(getAbsoluteBounds(docRef.current, nodeId));
    },
    [fitBounds]
  );

  // Focus requested frame when entering Design Mode from Flow Mode
  useEffect(() => {
    if (focusFrameId && doc.nodes[focusFrameId]) {
      const timer = window.setTimeout(() => focusNode(focusFrameId), 40);
      return () => window.clearTimeout(timer);
    }
  }, [focusFrameId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Create Frame from preset
  const handleCreateFramePreset = useCallback(
    (preset: FramePreset) => {
      const current = docRef.current;
      // Place next to rightmost top-level item
      let x = 80;
      let y = 80;
      if (current.rootIds.length > 0) {
        let maxRight = -Infinity;
        let refY = 80;
        for (const rid of current.rootIds) {
          const n = current.nodes[rid];
          if (!n) continue;
          if (n.x + n.width > maxRight) {
            maxRight = n.x + n.width;
            refY = n.y;
          }
        }
        if (Number.isFinite(maxRight)) {
          x = Math.round(maxRight + 100);
          y = Math.round(refY);
        }
      }

      const frame = createDesignNode(current, 'frame', {
        name: `${preset.name} ${
          Object.values(current.nodes).filter((n) => n.type === 'frame').length + 1
        }`,
        x,
        y,
        width: preset.width,
        height: preset.height,
      });

      const nextDoc = addNodeToDoc(current, frame);
      commitDoc(nextDoc);
      setSelectedIds(new Set([frame.id]));
      setActiveTool('select');
      setTimeout(() => fitBounds(getAbsoluteBounds(nextDoc, frame.id)), 20);
      onToast(`Frame "${frame.name}" criado e sincronizado com o Fluxo!`);
    },
    [commitDoc, fitBounds, onToast]
  );

  // Insert uploaded or pasted image(s)
  const handleInsertImages = useCallback(
    async (files: FileList | File[], worldPoint?: { x: number; y: number }) => {
      const imgs = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (imgs.length === 0) return;
      try {
        const loaded = await Promise.all(imgs.map(readImageFile));
        let nextDoc = docRef.current;
        const createdIds: string[] = [];

        const rect = canvasRef.current?.getBoundingClientRect();
        const centerWorld = worldPoint ?? {
          x: rect ? (rect.width / 2 - viewport.x) / viewport.zoom : 200,
          y: rect ? (rect.height / 2 - viewport.y) / viewport.zoom : 200,
        };

        loaded.forEach((img, idx) => {
          const maxSide = 480;
          const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
          const w = Math.round(img.width * ratio);
          const h = Math.round(img.height * ratio);
          const wx = Math.round(centerWorld.x - w / 2 + idx * 32);
          const wy = Math.round(centerWorld.y - h / 2 + idx * 32);

          const parentFrame = findContainingFrame(nextDoc, {
            x: wx + w / 2,
            y: wy + h / 2,
          });
          const parentPos = parentFrame
            ? getAbsolutePosition(nextDoc, parentFrame.id)
            : { x: 0, y: 0 };

          const node = createDesignNode(nextDoc, 'image', {
            name: img.suggestedTitle || 'Imagem',
            parentId: parentFrame?.id ?? null,
            x: wx - parentPos.x,
            y: wy - parentPos.y,
            width: w,
            height: h,
            imageDataUrl: img.dataUrl,
          });
          nextDoc = addNodeToDoc(nextDoc, node);
          createdIds.push(node.id);
        });

        commitDoc(nextDoc);
        setSelectedIds(new Set(createdIds));
        setActiveTool('select');
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Erro ao inserir imagem.');
      }
    },
    [commitDoc, onToast, viewport]
  );

  // Wheel zoom (centered on pointer)
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    // Pinch or Ctrl/Meta+wheel zooms; normal wheel also zooms cleanly (Shift pans horizontally)
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) < 1) {
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setViewport((prev) => {
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * factor));
        const wx = (mx - prev.x) / prev.zoom;
        const wy = (my - prev.y) / prev.zoom;
        return {
          zoom: nextZoom,
          x: mx - wx * nextZoom,
          y: my - wy * nextZoom,
        };
      });
    } else {
      setViewport((prev) => ({
        ...prev,
        x: prev.x - e.deltaX,
        y: prev.y - e.deltaY,
      }));
    }
  }, []);

  // Keyboard shortcuts (Figma-standard)
  useEffect(() => {
    const isTyping = (target: EventTarget | null) =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable);

    const onKeyDown = (e: KeyboardEvent) => {
      if (editingTextId) {
        if (e.key === 'Escape') {
          setEditingTextId(null);
        }
        return;
      }
      if (isTyping(e.target)) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      // Undo / Redo
      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((mod && key === 'z' && e.shiftKey) || (mod && key === 'y')) {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Duplicate
      if (mod && key === 'd') {
        e.preventDefault();
        if (selectedIds.size > 0) {
          const { doc: nextDoc, newIds } = duplicateNodesInDoc(
            docRef.current,
            Array.from(selectedIds)
          );
          commitDoc(nextDoc);
          setSelectedIds(new Set(newIds));
        }
        return;
      }

      // Copy / Paste design nodes
      if (mod && key === 'c') {
        if (selectedIds.size > 0) {
          clipboardRef.current = Array.from(selectedIds);
          onToast(
            selectedIds.size === 1
              ? 'Elemento copiado!'
              : `${selectedIds.size} elementos copiados!`
          );
        }
        return;
      }
      if (mod && key === 'v') {
        if (clipboardRef.current.length > 0) {
          const valid = clipboardRef.current.filter((id) =>
            Boolean(docRef.current.nodes[id])
          );
          if (valid.length > 0) {
            e.preventDefault();
            const { doc: nextDoc, newIds } = duplicateNodesInDoc(
              docRef.current,
              valid,
              28,
              28
            );
            commitDoc(nextDoc);
            setSelectedIds(new Set(newIds));
          }
        }
        return;
      }

      // Group / Ungroup
      if (mod && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) {
          const first = Array.from(selectedIds)[0];
          if (first && docRef.current.nodes[first]?.type === 'group') {
            const { doc: nextDoc, releasedIds } = ungroupNodeInDoc(
              docRef.current,
              first
            );
            commitDoc(nextDoc);
            setSelectedIds(new Set(releasedIds));
          }
        } else if (selectedIds.size >= 2) {
          const { doc: nextDoc, groupId } = groupNodesInDoc(
            docRef.current,
            Array.from(selectedIds)
          );
          if (groupId) {
            commitDoc(nextDoc);
            setSelectedIds(new Set([groupId]));
          }
        }
        return;
      }

      // Select all
      if (mod && key === 'a') {
        e.preventDefault();
        setSelectedIds(new Set(docRef.current.rootIds));
        return;
      }

      // Delete
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.size > 0) {
          e.preventDefault();
          const nextDoc = deleteNodesFromDoc(docRef.current, selectedIds);
          commitDoc(nextDoc);
          setSelectedIds(new Set());
        }
        return;
      }

      // Escape / Enter in Pen Tool or Vector Edit Mode
      if (e.key === 'Enter' && penDraft) {
        e.preventDefault();
        finishPenDraft(false);
        return;
      }
      if (e.key === 'Escape') {
        if (penDraft) {
          finishPenDraft(false);
          return;
        }
        if (editingVectorId) {
          setEditingVectorId(null);
          return;
        }
        setActiveTool('select');
        setSelectedIds(new Set());
        setDrawDraft(null);
        return;
      }
      if (e.key === 'Enter' && editingVectorId) {
        e.preventDefault();
        setEditingVectorId(null);
        return;
      }

      // Arrow nudging
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) &&
        selectedIds.size > 0
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const patches: Record<string, Partial<DesignNode>> = {};
        selectedIds.forEach((id) => {
          const n = docRef.current.nodes[id];
          if (n && !n.locked) {
            patches[id] = { x: n.x + dx, y: n.y + dy };
          }
        });
        commitDoc(updateNodesInDoc(docRef.current, patches));
        return;
      }

      // Z-order brackets
      if (e.key === ']' && selectedIds.size === 1) {
        const id = Array.from(selectedIds)[0];
        commitDoc(reorderNodeZIndex(docRef.current, id, mod ? 'front' : 'forward'));
        return;
      }
      if (e.key === '[' && selectedIds.size === 1) {
        const id = Array.from(selectedIds)[0];
        commitDoc(reorderNodeZIndex(docRef.current, id, mod ? 'back' : 'backward'));
        return;
      }

      // Ctrl+Alt+K: Create Component
      if (mod && e.altKey && key === 'k') {
        e.preventDefault();
        handleCreateComponent();
        return;
      }

      // Shift+A: Toggle or Wrap Auto Layout
      if (!mod && e.shiftKey && key === 'a') {
        e.preventDefault();
        handleToggleAutoLayout();
        return;
      }

      // Zoom shortcuts
      if (e.shiftKey && e.key === '!') {
        e.preventDefault();
        fitAll();
        return;
      }
      if (e.shiftKey && e.key === ')') {
        e.preventDefault();
        setViewport((prev) => ({ ...prev, zoom: 1 }));
        return;
      }

      // Single-key tool shortcuts
      if (!mod) {
        if (key === 'v') setActiveTool('select');
        else if (key === 'h') setActiveTool('hand');
        else if (key === 'f') setActiveTool('frame');
        else if (key === 'r') setActiveTool('rectangle');
        else if (key === 'o') setActiveTool('ellipse');
        else if (key === 'l' && e.shiftKey) setActiveTool('arrow');
        else if (key === 'l') setActiveTool('line');
        else if (key === 'p' && e.shiftKey) setActiveTool('polygon');
        else if (key === 'p') {
          setEditingVectorId(null);
          setActiveTool('pen');
        }
        else if (key === 's') setActiveTool('star');
        else if (key === 't') setActiveTool('text');
        else if (key === 'i') imageInputRef.current?.click();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    commitDoc,
    editingTextId,
    editingVectorId,
    finishPenDraft,
    fitAll,
    handleCreateComponent,
    handleRedo,
    handleToggleAutoLayout,
    handleUndo,
    onToast,
    penDraft,
    selectedIds,
  ]);

  // Clipboard image & SVG paste into Design Canvas
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (text && /^<svg[\s>]/i.test(text)) {
        e.preventDefault();
        handleImportSvgText(text, 'SVG Colado');
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        handleInsertImages(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleImportSvgText, handleInsertImages]);

  // Start dragging selected nodes
  const beginMoveSelection = (
    e: React.PointerEvent,
    idsToMove: Set<string>
  ) => {
    const current = docRef.current;
    // Filter out descendants if their ancestor is also moving
    const topMoving = Array.from(idsToMove).filter((id) => {
      const node = current.nodes[id];
      if (!node || node.locked) return false;
      let p = node.parentId;
      while (p) {
        if (idsToMove.has(p)) return false;
        p = current.nodes[p]?.parentId ?? null;
      }
      return true;
    });
    if (topMoving.length === 0) return;

    const initialBounds = getSelectionBounds(current, topMoving);
    if (!initialBounds) return;
    const worldPt = screenToWorld(e.clientX, e.clientY);

    moveRef.current = {
      snapshot: current,
      startWorldX: worldPt.x,
      startWorldY: worldPt.y,
      moved: false,
      initialBounds,
      origins: topMoving.map((id) => ({
        id,
        x: current.nodes[id].x,
        y: current.nodes[id].y,
      })),
    };
  };

  // Start resizing selection
  const beginResize = (e: React.PointerEvent, handle: ResizeHandle) => {
    e.stopPropagation();
    const current = docRef.current;
    const ids = Array.from(selectedIds).filter(
      (id) => current.nodes[id] && !current.nodes[id].locked
    );
    if (ids.length === 0) return;
    const initialBounds = getSelectionBounds(current, ids);
    if (!initialBounds) return;
    const worldPt = screenToWorld(e.clientX, e.clientY);

    resizeRef.current = {
      snapshot: current,
      handle,
      startWorldX: worldPt.x,
      startWorldY: worldPt.y,
      moved: false,
      initialBounds,
      origins: ids.map((id) => {
        const n = current.nodes[id];
        const abs = getAbsolutePosition(current, id);
        return {
          id,
          x: n.x,
          y: n.y,
          width: n.width,
          height: n.height,
          absX: abs.x,
          absY: abs.y,
        };
      }),
    };
  };

  // Start rotating single node
  const beginRotate = (e: React.PointerEvent, nodeId: string) => {
    e.stopPropagation();
    const current = docRef.current;
    const node = current.nodes[nodeId];
    if (!node || node.locked) return;
    const abs = getAbsoluteBounds(current, nodeId);
    const centerX = abs.x + abs.width / 2;
    const centerY = abs.y + abs.height / 2;
    const worldPt = screenToWorld(e.clientX, e.clientY);
    const startAngle =
      (Math.atan2(worldPt.y - centerY, worldPt.x - centerX) * 180) / Math.PI;

    rotateRef.current = {
      snapshot: current,
      nodeId,
      centerX,
      centerY,
      startAngle,
      origRotation: node.rotation,
      moved: false,
    };
  };

  // Canvas background pointer down
  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (editingTextId) {
      setEditingTextId(null);
    }
    if (editingVectorId && activeTool === 'select') {
      setEditingVectorId(null);
    }

    // Middle click or Hand tool or Spacebar = Pan
    if (e.button === 1 || activeTool === 'hand' || spacePressed) {
      e.preventDefault();
      panRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: viewport.x,
        origY: viewport.y,
      };
      return;
    }

    if (e.button !== 0) return;

    const worldPt = screenToWorld(e.clientX, e.clientY);

    // Pen Tool: click to add point, drag to pull cubic Bezier handles, click first point to close
    if (activeTool === 'pen') {
      e.preventDefault();
      if (penDraft && penDraft.points.length >= 2) {
        const first = penDraft.points[0];
        const distToFirst = Math.hypot(worldPt.x - first.x, worldPt.y - first.y);
        if (distToFirst <= 10 / viewport.zoom) {
          finishPenDraft(true);
          return;
        }
      }
      const newPt: VectorPoint = {
        x: Math.round(worldPt.x),
        y: Math.round(worldPt.y),
        handleIn: null,
        handleOut: null,
      };
      setPenDraft((prev) => ({
        points: prev ? [...prev.points, newPt] : [newPt],
        cursor: worldPt,
        draggingHandle: true,
      }));
      return;
    }

    // Drawing a new shape / frame / text
    if (activeTool !== 'select' && activeTool !== 'image') {
      e.preventDefault();
      setDrawDraft({
        tool: activeTool as DesignNodeType,
        startX: worldPt.x,
        startY: worldPt.y,
        currX: worldPt.x,
        currY: worldPt.y,
      });
      return;
    }

    // Marquee selection on empty canvas
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const additive = e.shiftKey || e.metaKey || e.ctrlKey;
    const baseSelected = additive ? new Set(selectedIds) : new Set<string>();
    if (!additive) setSelectedIds(new Set());

    setMarquee({
      startX: e.clientX - rect.left,
      startY: e.clientY - rect.top,
      currX: e.clientX - rect.left,
      currY: e.clientY - rect.top,
      additive,
      baseSelected,
    });
  };

  // Node pointer down
  const handleNodePointerDown = (e: React.PointerEvent, nodeId: string) => {
    if (activeTool === 'hand' || spacePressed || e.button === 1) return;
    if (activeTool !== 'select') return; // Allow drawing directly inside a frame!
    e.stopPropagation();

    const node = docRef.current.nodes[nodeId];
    if (!node || node.locked) return;

    const additive = e.shiftKey || e.metaKey || e.ctrlKey;
    let nextSelected: Set<string>;
    if (additive) {
      nextSelected = new Set(selectedIds);
      if (nextSelected.has(nodeId)) nextSelected.delete(nodeId);
      else nextSelected.add(nodeId);
    } else if (selectedIds.has(nodeId)) {
      nextSelected = selectedIds;
    } else {
      nextSelected = new Set([nodeId]);
    }

    setSelectedIds(nextSelected);
    if (nextSelected.has(nodeId)) {
      beginMoveSelection(e, nextSelected);
    }
  };

  // Global pointer move & pointer up
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      // 1. Pan
      if (panRef.current) {
        const dx = e.clientX - panRef.current.startClientX;
        const dy = e.clientY - panRef.current.startClientY;
        setViewport((prev) => ({
          ...prev,
          x: panRef.current!.origX + dx,
          y: panRef.current!.origY + dy,
        }));
        return;
      }

      // 1b. Pen Tool live cursor + Bezier handle drag
      if (penDraft) {
        const wp = screenToWorld(e.clientX, e.clientY);
        setPenDraft((prev) => {
          if (!prev) return null;
          if (!prev.draggingHandle || prev.points.length === 0) {
            return { ...prev, cursor: wp };
          }
          const pts = [...prev.points];
          const last = pts[pts.length - 1];
          const dx = wp.x - last.x;
          const dy = wp.y - last.y;
          if (Math.hypot(dx, dy) > 3 / viewport.zoom) {
            pts[pts.length - 1] = {
              ...last,
              handleOut: { x: wp.x, y: wp.y },
              handleIn: { x: last.x - dx, y: last.y - dy },
            };
          }
          return { ...prev, points: pts, cursor: wp };
        });
        return;
      }

      // 1c. Vector Edit Mode vertex / handle drag
      if (vectorDragRef.current) {
        const vd = vectorDragRef.current;
        const wp = screenToWorld(e.clientX, e.clientY);
        const node = vd.snapshot.nodes[vd.nodeId];
        if (!node || !node.vector) return;
        const abs = getAbsolutePosition(vd.snapshot, vd.nodeId);
        const v = node.vector;
        const sx = (v.origWidth ?? node.width) / Math.max(1, node.width);
        const sy = (v.origHeight ?? node.height) / Math.max(1, node.height);
        const lx = (wp.x - abs.x) * sx;
        const ly = (wp.y - abs.y) * sy;

        const nextPoints = v.points.map((pt, idx) => {
          if (idx !== vd.pointIndex) return pt;
          if (vd.part === 'anchor') {
            const dx = lx - pt.x;
            const dy = ly - pt.y;
            return {
              x: lx,
              y: ly,
              handleIn: pt.handleIn
                ? { x: pt.handleIn.x + dx, y: pt.handleIn.y + dy }
                : null,
              handleOut: pt.handleOut
                ? { x: pt.handleOut.x + dx, y: pt.handleOut.y + dy }
                : null,
            };
          }
          if (vd.part === 'handleIn') {
            return { ...pt, handleIn: { x: lx, y: ly } };
          }
          return { ...pt, handleOut: { x: lx, y: ly } };
        });

        vd.moved = true;
        onChangeDoc(
          updateNodesInDoc(vd.snapshot, {
            [vd.nodeId]: {
              vector: { ...v, points: nextPoints },
            },
          })
        );
        return;
      }

      // 2. Draw new shape
      if (drawDraft) {
        const wp = screenToWorld(e.clientX, e.clientY);
        let currX = wp.x;
        let currY = wp.y;
        if (e.shiftKey) {
          const dx = currX - drawDraft.startX;
          const dy = currY - drawDraft.startY;
          const side = Math.max(Math.abs(dx), Math.abs(dy));
          currX = drawDraft.startX + Math.sign(dx || 1) * side;
          currY = drawDraft.startY + Math.sign(dy || 1) * side;
        }
        setDrawDraft((prev) => (prev ? { ...prev, currX, currY } : null));
        return;
      }

      // 3. Move selected nodes + Smart Guides
      if (moveRef.current) {
        const m = moveRef.current;
        const wp = screenToWorld(e.clientX, e.clientY);
        let rawDx = wp.x - m.startWorldX;
        let rawDy = wp.y - m.startWorldY;

        if (e.shiftKey) {
          if (Math.abs(rawDx) > Math.abs(rawDy)) rawDy = 0;
          else rawDx = 0;
        }

        if (Math.abs(rawDx) > 1 || Math.abs(rawDy) > 1) {
          m.moved = true;
        }

        const proposed: BoundingBox = {
          x: m.initialBounds.x + rawDx,
          y: m.initialBounds.y + rawDy,
          width: m.initialBounds.width,
          height: m.initialBounds.height,
        };

        const movingSet = new Set(m.origins.map((o) => o.id));
        const { dx: snapDx, dy: snapDy, guides } = e.altKey
          ? { dx: 0, dy: 0, guides: [] }
          : computeSmartGuides(m.snapshot, movingSet, proposed, 6 / viewport.zoom);

        setSmartGuides(guides);

        const finalDx = Math.round(rawDx + snapDx);
        const finalDy = Math.round(rawDy + snapDy);

        const patches: Record<string, Partial<DesignNode>> = {};
        for (const orig of m.origins) {
          patches[orig.id] = {
            x: orig.x + finalDx,
            y: orig.y + finalDy,
          };
        }
        onChangeDoc(updateNodesInDoc(m.snapshot, patches));
        return;
      }

      // 4. Resize selected nodes
      if (resizeRef.current) {
        const r = resizeRef.current;
        const wp = screenToWorld(e.clientX, e.clientY);
        const dx = wp.x - r.startWorldX;
        const dy = wp.y - r.startWorldY;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) r.moved = true;

        const b = r.initialBounds;
        let left = b.x;
        let top = b.y;
        let right = b.x + b.width;
        let bottom = b.y + b.height;

        if (r.handle.includes('w')) left += dx;
        if (r.handle.includes('e')) right += dx;
        if (r.handle.includes('n')) top += dy;
        if (r.handle.includes('s')) bottom += dy;

        if (e.altKey) {
          if (r.handle.includes('w')) right -= dx;
          if (r.handle.includes('e')) left -= dx;
          if (r.handle.includes('n')) bottom -= dy;
          if (r.handle.includes('s')) top -= dy;
        }

        let newW = Math.max(4, right - left);
        let newH = Math.max(4, bottom - top);

        if (e.shiftKey && b.width > 0 && b.height > 0) {
          const aspect = b.width / b.height;
          if (newW / newH > aspect) {
            newW = newH * aspect;
          } else {
            newH = newW / aspect;
          }
          if (r.handle.includes('w')) left = right - newW;
          if (r.handle.includes('n')) top = bottom - newH;
        }

        const scaleX = newW / Math.max(1, b.width);
        const scaleY = newH / Math.max(1, b.height);

        const patches: Record<string, Partial<DesignNode>> = {};
        const resizedFrames: {
          id: string;
          oldW: number;
          oldH: number;
          newW: number;
          newH: number;
        }[] = [];

        for (const orig of r.origins) {
          const relX = orig.absX - b.x;
          const relY = orig.absY - b.y;
          const targetAbsX = left + relX * scaleX;
          const targetAbsY = top + relY * scaleY;
          const deltaX = targetAbsX - orig.absX;
          const deltaY = targetAbsY - orig.absY;
          const nextW = Math.max(2, Math.round(orig.width * scaleX));
          const nextH = Math.max(2, Math.round(orig.height * scaleY));
          patches[orig.id] = {
            x: Math.round(orig.x + deltaX),
            y: Math.round(orig.y + deltaY),
            width: nextW,
            height: nextH,
            ...(nextW !== orig.width ? { layoutSizingHorizontal: 'fixed' } : {}),
            ...(nextH !== orig.height ? { layoutSizingVertical: 'fixed' } : {}),
          };
          if (r.snapshot.nodes[orig.id]?.type === 'frame') {
            resizedFrames.push({
              id: orig.id,
              oldW: orig.width,
              oldH: orig.height,
              newW: nextW,
              newH: nextH,
            });
          }
        }

        let nextDoc = updateNodesInDoc(r.snapshot, patches);
        for (const rf of resizedFrames) {
          nextDoc = applyConstraintsOnResize(
            nextDoc,
            rf.id,
            rf.oldW,
            rf.oldH,
            rf.newW,
            rf.newH
          );
        }
        onChangeDoc(runAutoLayout(nextDoc));
        return;
      }

      // 5. Rotate node
      if (rotateRef.current) {
        const rot = rotateRef.current;
        const wp = screenToWorld(e.clientX, e.clientY);
        const angle =
          (Math.atan2(wp.y - rot.centerY, wp.x - rot.centerX) * 180) / Math.PI;
        let nextAngle = rot.origRotation + (angle - rot.startAngle);
        if (e.shiftKey) {
          nextAngle = Math.round(nextAngle / 15) * 15;
        } else {
          nextAngle = Math.round(nextAngle);
        }
        rot.moved = true;
        onChangeDoc(
          updateNodesInDoc(rot.snapshot, {
            [rot.nodeId]: { rotation: nextAngle },
          })
        );
        return;
      }

      // 6. Marquee selection
      if (marquee) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const currX = e.clientX - rect.left;
        const currY = e.clientY - rect.top;
        setMarquee((prev) => (prev ? { ...prev, currX, currY } : null));

        const x1 = (Math.min(marquee.startX, currX) - viewport.x) / viewport.zoom;
        const y1 = (Math.min(marquee.startY, currY) - viewport.y) / viewport.zoom;
        const x2 = (Math.max(marquee.startX, currX) - viewport.x) / viewport.zoom;
        const y2 = (Math.max(marquee.startY, currY) - viewport.y) / viewport.zoom;

        const nextSel = new Set(marquee.baseSelected);
        for (const node of Object.values(docRef.current.nodes)) {
          if (!node.visible || node.locked) continue;
          const b = getAbsoluteBounds(docRef.current, node.id);
          const intersects =
            b.x < x2 && b.x + b.width > x1 && b.y < y2 && b.y + b.height > y1;
          if (intersects) nextSel.add(node.id);
        }
        setSelectedIds(nextSel);
      }
    };

    const onPointerUp = () => {
      panRef.current = null;

      if (penDraft?.draggingHandle) {
        setPenDraft((prev) =>
          prev ? { ...prev, draggingHandle: false } : null
        );
      }

      if (vectorDragRef.current) {
        const vd = vectorDragRef.current;
        vectorDragRef.current = null;
        if (vd.moved) {
          setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), vd.snapshot]);
          setFuture([]);
        }
      }

      if (moveRef.current) {
        const m = moveRef.current;
        moveRef.current = null;
        setSmartGuides([]);
        if (m.moved) {
          // Auto-reparent non-frame nodes into/out of containing frames!
          let finalDoc = docRef.current;
          for (const orig of m.origins) {
            const node = finalDoc.nodes[orig.id];
            if (!node || node.type === 'frame') continue;
            const abs = getAbsoluteBounds(finalDoc, orig.id);
            const center = {
              x: abs.x + abs.width / 2,
              y: abs.y + abs.height / 2,
            };
            const exclude = new Set([orig.id, ...getDescendantIds(finalDoc, orig.id)]);
            const targetFrame = findContainingFrame(finalDoc, center, exclude);
            const targetParentId = targetFrame ? targetFrame.id : null;
            if (node.parentId !== targetParentId) {
              finalDoc = reparentNodeInDoc(finalDoc, orig.id, targetParentId);
            }
            if (
              targetParentId &&
              isAutoLayoutFrame(finalDoc.nodes[targetParentId]) &&
              !finalDoc.nodes[orig.id]?.layoutAbsolute
            ) {
              finalDoc = reorderChildInAutoLayout(
                finalDoc,
                targetParentId,
                orig.id,
                center
              );
            }
          }
          finalDoc = runAutoLayout(finalDoc);
          setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), m.snapshot]);
          setFuture([]);
          onChangeDoc(finalDoc);
        }
      }

      if (resizeRef.current) {
        const r = resizeRef.current;
        resizeRef.current = null;
        if (r.moved) {
          setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), r.snapshot]);
          setFuture([]);
        }
      }

      if (rotateRef.current) {
        const rot = rotateRef.current;
        rotateRef.current = null;
        if (rot.moved) {
          setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), rot.snapshot]);
          setFuture([]);
        }
      }

      if (drawDraft) {
        const current = docRef.current;
        const x = Math.min(drawDraft.startX, drawDraft.currX);
        const y = Math.min(drawDraft.startY, drawDraft.currY);
        const dragW = Math.abs(drawDraft.currX - drawDraft.startX);
        const dragH = Math.abs(drawDraft.currY - drawDraft.startY);
        const isClick = dragW < 6 && dragH < 6;

        const defaultSizes: Partial<Record<DesignNodeType, [number, number]>> = {
          frame: [393, 852],
          rectangle: [180, 110],
          ellipse: [120, 120],
          line: [180, 4],
          arrow: [180, 4],
          polygon: [120, 120],
          star: [120, 120],
          text: [220, 44],
        };
        const [defW, defH] = defaultSizes[drawDraft.tool] ?? [160, 100];
        const width = Math.max(
          drawDraft.tool === 'line' || drawDraft.tool === 'arrow' ? 20 : 12,
          Math.round(isClick ? defW : dragW)
        );
        const height = Math.max(
          drawDraft.tool === 'line' || drawDraft.tool === 'arrow' ? 4 : 12,
          Math.round(isClick ? defH : dragH)
        );

        const parentFrame =
          drawDraft.tool === 'frame'
            ? null
            : findContainingFrame(current, {
                x: x + width / 2,
                y: y + height / 2,
              });
        const parentAbs = parentFrame
          ? getAbsolutePosition(current, parentFrame.id)
          : { x: 0, y: 0 };

        // Pick smart text color based on background (dark text inside light frame, light text on dark canvas)
        const textFill = parentFrame ? '#0f172a' : '#f8fafc';

        const created = createDesignNode(current, drawDraft.tool, {
          parentId: parentFrame?.id ?? null,
          x: Math.round(x - parentAbs.x),
          y: Math.round(y - parentAbs.y),
          width,
          height,
          ...(drawDraft.tool === 'text' ? { fill: textFill } : {}),
        });

        const nextDoc = addNodeToDoc(current, created);
        commitDoc(nextDoc);
        setSelectedIds(new Set([created.id]));
        setActiveTool('select');
        if (created.type === 'text') {
          setEditingTextId(created.id);
        }
        setDrawDraft(null);
      }

      if (marquee) {
        setMarquee(null);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [commitDoc, drawDraft, marquee, onChangeDoc, penDraft, screenToWorld, viewport]);

  const selectionBounds = useMemo(
    () => getSelectionBounds(doc, selectedIds),
    [doc, selectedIds]
  );

  const singleSelectedNode =
    selectedIds.size === 1
      ? doc.nodes[Array.from(selectedIds)[0]] ?? null
      : null;

  // Recursive node renderer
  const renderNodeElement = (nodeId: string): React.ReactNode => {
    const node = doc.nodes[nodeId];
    if (!node || !node.visible) return null;

    const children = doc.childrenById[nodeId] ?? [];
    const isTopFrame = node.type === 'frame' && node.parentId === null;
    const isSelected = selectedIds.has(nodeId);
    const isHovered = hoveredId === nodeId && !isSelected;
    const isEditingThisText = editingTextId === nodeId;

    const shadowCss = node.shadow?.enabled
      ? `${node.shadow.x}px ${node.shadow.y}px ${node.shadow.blur}px ${node.shadow.spread}px ${node.shadow.color}`
      : undefined;

    const borderCss =
      node.stroke && node.stroke !== 'transparent' && node.strokeWidth > 0
        ? `${node.strokeWidth}px ${node.strokeStyle ?? 'solid'} ${node.stroke}`
        : undefined;

    const commonStyle: React.CSSProperties = {
      position: 'absolute',
      left: node.x,
      top: node.y,
      width: node.width,
      height: node.height,
      transform: node.rotation ? `rotate(${node.rotation}deg)` : undefined,
      opacity: node.opacity,
      boxSizing: 'border-box',
    };

    const pointerProps = {
      onPointerDown: (e: React.PointerEvent) => handleNodePointerDown(e, nodeId),
      onPointerEnter: (e: React.PointerEvent) => {
        e.stopPropagation();
        setHoveredId(nodeId);
      },
      onPointerLeave: (e: React.PointerEvent) => {
        e.stopPropagation();
        setHoveredId((prev) => (prev === nodeId ? null : prev));
      },
    };

    // Frame / Group container
    if (node.type === 'frame' || node.type === 'group') {
      return (
        <div
          key={nodeId}
          {...pointerProps}
          style={{
            ...commonStyle,
            backgroundColor:
              node.type === 'frame' && node.fill !== 'transparent'
                ? node.fill
                : 'transparent',
            border: node.type === 'frame' ? borderCss : undefined,
            borderRadius: node.type === 'frame' ? node.cornerRadius : 0,
            boxShadow: shadowCss,
            overflow: node.type === 'frame' && node.clipContent ? 'hidden' : 'visible',
          }}
          className={
            isHovered ? 'outline-1 outline-indigo-400/70' : undefined
          }
        >
          {/* Figma-style Top-Level Frame / Component / Instance Header Label */}
          {(isTopFrame || node.isComponent || node.componentId) && (
            <div
              onPointerDown={(e) => handleNodePointerDown(e, nodeId)}
              style={{
                position: 'absolute',
                left: 0,
                top: -26 / viewport.zoom,
                transformOrigin: 'left bottom',
                transform: `scale(${1 / viewport.zoom})`,
              }}
              className={`flex items-center gap-1.5 whitespace-nowrap select-none cursor-pointer px-1 py-0.5 rounded text-xs font-semibold ${
                node.isComponent || node.componentId
                  ? isSelected
                    ? 'text-purple-300'
                    : 'text-purple-400/90 hover:text-purple-300'
                  : isSelected
                  ? 'text-indigo-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {node.isComponent && <span className="text-[11px]">❖</span>}
              {node.componentId && <span className="text-[11px]">◇</span>}
              <span>
                {node.name}
                {node.isComponent && node.variantName
                  ? ` / ${node.variantName}`
                  : ''}
              </span>
              {node.autoLayout?.enabled && (
                <span className="rounded bg-sky-500/20 border border-sky-400/40 px-1 py-px text-[9px] font-bold text-sky-300">
                  AL
                </span>
              )}
              <span className="text-[10px] font-mono opacity-60">
                {Math.round(node.width)}×{Math.round(node.height)}
              </span>
            </div>
          )}

          {children.map((cid) => renderNodeElement(cid))}
        </div>
      );
    }

    // Rectangle
    if (node.type === 'rectangle') {
      return (
        <div
          key={nodeId}
          {...pointerProps}
          style={{
            ...commonStyle,
            backgroundColor: node.fill === 'transparent' ? 'transparent' : node.fill,
            border: borderCss,
            borderRadius: node.cornerRadius,
            boxShadow: shadowCss,
          }}
          className={isHovered ? 'outline-1 outline-indigo-400/80' : undefined}
        />
      );
    }

    // Ellipse
    if (node.type === 'ellipse') {
      return (
        <div
          key={nodeId}
          {...pointerProps}
          style={{
            ...commonStyle,
            backgroundColor: node.fill === 'transparent' ? 'transparent' : node.fill,
            border: borderCss,
            borderRadius: '9999px',
            boxShadow: shadowCss,
          }}
          className={isHovered ? 'outline-1 outline-indigo-400/80' : undefined}
        />
      );
    }

    // Polygon & Star (SVG)
    if (node.type === 'polygon' || node.type === 'star') {
      const pts =
        node.type === 'polygon'
          ? getPolygonPoints(node.width, node.height, node.sides ?? 3)
          : getStarPoints(
              node.width,
              node.height,
              node.starPoints ?? 5,
              node.starInnerRadius ?? 0.42
            );
      const ptsStr = pts.map((p) => `${p.x},${p.y}`).join(' ');
      const dash =
        node.strokeStyle === 'dashed'
          ? '8 5'
          : node.strokeStyle === 'dotted'
          ? '2 4'
          : undefined;
      return (
        <svg
          key={nodeId}
          {...pointerProps}
          style={{
            ...commonStyle,
            overflow: 'visible',
            filter: node.shadow?.enabled
              ? `drop-shadow(${node.shadow.x}px ${node.shadow.y}px ${node.shadow.blur}px ${node.shadow.color})`
              : undefined,
          }}
          viewBox={`0 0 ${Math.max(1, node.width)} ${Math.max(1, node.height)}`}
        >
          <polygon
            points={ptsStr}
            fill={node.fill === 'transparent' ? 'none' : node.fill}
            stroke={
              node.stroke === 'transparent' || node.strokeWidth === 0
                ? 'none'
                : node.stroke
            }
            strokeWidth={node.strokeWidth}
            strokeDasharray={dash}
          />
        </svg>
      );
    }

    // Vector (Pen Tool & Boolean Results)
    if (node.type === 'vector') {
      const { d, viewBoxW, viewBoxH, fillRule } = getVectorNodeSvgPath(node);
      const dash =
        node.strokeStyle === 'dashed'
          ? '8 5'
          : node.strokeStyle === 'dotted'
          ? '2 4'
          : undefined;
      return (
        <svg
          key={nodeId}
          {...pointerProps}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (
              !node.locked &&
              node.vector &&
              node.vector.points.length > 0 &&
              !node.vector.svgPath
            ) {
              setEditingVectorId(nodeId);
            }
          }}
          style={{
            ...commonStyle,
            overflow: 'visible',
            filter: node.shadow?.enabled
              ? `drop-shadow(${node.shadow.x}px ${node.shadow.y}px ${node.shadow.blur}px ${node.shadow.color})`
              : undefined,
          }}
          viewBox={`0 0 ${viewBoxW} ${viewBoxH}`}
          preserveAspectRatio="none"
        >
          {d && (
            <path
              d={d}
              fill={node.fill === 'transparent' ? 'none' : node.fill}
              fillRule={fillRule}
              stroke={
                node.stroke === 'transparent' || node.strokeWidth === 0
                  ? 'none'
                  : node.stroke
              }
              strokeWidth={node.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={dash}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      );
    }

    // Line & Arrow (SVG)
    if (node.type === 'line' || node.type === 'arrow') {
      const strokeColor =
        node.stroke && node.stroke !== 'transparent' ? node.stroke : '#e2e8f0';
      const sw = Math.max(1, node.strokeWidth || 2);
      const midY = node.height / 2;
      const headLen = Math.max(10, sw * 4);
      const dash =
        node.strokeStyle === 'dashed'
          ? '8 5'
          : node.strokeStyle === 'dotted'
          ? '2 4'
          : undefined;

      return (
        <svg
          key={nodeId}
          {...pointerProps}
          style={{ ...commonStyle, overflow: 'visible' }}
          viewBox={`0 0 ${Math.max(1, node.width)} ${Math.max(4, node.height)}`}
        >
          {/* Invisible fat hit target */}
          <line
            x1={0}
            y1={midY}
            x2={node.width}
            y2={midY}
            stroke="transparent"
            strokeWidth={Math.max(14, sw + 10)}
          />
          <line
            x1={0}
            y1={midY}
            x2={node.width}
            y2={midY}
            stroke={strokeColor}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeDasharray={dash}
          />
          {node.type === 'arrow' && (
            <polyline
              points={`${node.width - headLen},${midY - headLen * 0.55} ${node.width},${midY} ${node.width - headLen},${midY + headLen * 0.55}`}
              fill="none"
              stroke={strokeColor}
              strokeWidth={sw}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>
      );
    }

    // Text
    if (node.type === 'text') {
      return (
        <div
          key={nodeId}
          {...pointerProps}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (!node.locked) setEditingTextId(nodeId);
          }}
          style={{
            ...commonStyle,
            color: node.fill === 'transparent' ? '#0f172a' : node.fill,
            fontSize: node.fontSize ?? 20,
            fontWeight: node.fontWeight ?? 600,
            fontFamily: node.fontFamily ?? 'Inter, system-ui, sans-serif',
            textAlign: node.textAlign ?? 'left',
            lineHeight: node.lineHeight ?? 1.3,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
          className={
            isHovered ? 'outline-1 outline-indigo-400/70' : undefined
          }
        >
          {isEditingThisText ? (
            <textarea
              autoFocus
              value={node.text ?? ''}
              onChange={(e) => {
                const cur = docRef.current;
                const owningInst = findOwningInstance(cur, nodeId);
                const prevOverrides = new Set(node.overrides ?? []);
                if (owningInst) prevOverrides.add('text');
                const updated = updateNodesInDoc(cur, {
                  [nodeId]: {
                    text: e.target.value,
                    ...(owningInst
                      ? { overrides: Array.from(prevOverrides) }
                      : {}),
                  },
                });
                onChangeDoc(syncAllInstancesFromComponents(updated));
              }}
              onBlur={() => setEditingTextId(null)}
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                height: '100%',
                resize: 'none',
                background: 'rgba(99,102,241,0.08)',
                color: 'inherit',
                font: 'inherit',
                textAlign: 'inherit',
                lineHeight: 'inherit',
                outline: '1px solid #6366f1',
                borderRadius: 4,
              }}
            />
          ) : (
            node.text || 'Texto'
          )}
        </div>
      );
    }

    // Image
    if (node.type === 'image') {
      return (
        <div
          key={nodeId}
          {...pointerProps}
          style={{
            ...commonStyle,
            borderRadius: node.cornerRadius,
            border: borderCss,
            boxShadow: shadowCss,
            overflow: 'hidden',
            backgroundColor: node.fill,
          }}
          className={isHovered ? 'outline-1 outline-indigo-400/80' : undefined}
        >
          {node.imageDataUrl && (
            <img
              src={node.imageDataUrl}
              alt={node.name}
              draggable={false}
              style={{
                width: '100%',
                height: '100%',
                objectFit: node.imageFit ?? 'cover',
                display: 'block',
                pointerEvents: 'none',
              }}
            />
          )}
        </div>
      );
    }

    return null;
  };

  const cursorClass =
    activeTool === 'hand' || spacePressed
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool !== 'select'
      ? 'cursor-crosshair'
      : 'cursor-default';

  const handleSize = 8 / viewport.zoom;
  const strokeInv = 1.5 / viewport.zoom;

  const resizeHandles: { id: ResizeHandle; x: number; y: number }[] =
    selectionBounds
      ? [
          { id: 'nw', x: selectionBounds.x, y: selectionBounds.y },
          {
            id: 'n',
            x: selectionBounds.x + selectionBounds.width / 2,
            y: selectionBounds.y,
          },
          {
            id: 'ne',
            x: selectionBounds.x + selectionBounds.width,
            y: selectionBounds.y,
          },
          {
            id: 'e',
            x: selectionBounds.x + selectionBounds.width,
            y: selectionBounds.y + selectionBounds.height / 2,
          },
          {
            id: 'se',
            x: selectionBounds.x + selectionBounds.width,
            y: selectionBounds.y + selectionBounds.height,
          },
          {
            id: 's',
            x: selectionBounds.x + selectionBounds.width / 2,
            y: selectionBounds.y + selectionBounds.height,
          },
          {
            id: 'sw',
            x: selectionBounds.x,
            y: selectionBounds.y + selectionBounds.height,
          },
          {
            id: 'w',
            x: selectionBounds.x,
            y: selectionBounds.y + selectionBounds.height / 2,
          },
        ]
      : [];

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden bg-slate-950 relative">
      {/* Hidden image & SVG uploaders */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleInsertImages(e.target.files);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={svgInputRef}
        type="file"
        accept=".svg,image/svg+xml"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleImportSvgFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Left Sidebar: Layers */}
      <DesignLayersPanel
        doc={doc}
        selectedIds={selectedIds}
        onSelect={(id, additive) => {
          setSelectedIds((prev) => {
            if (!additive) return new Set([id]);
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          });
        }}
        onRename={(id, name) =>
          commitDoc(updateNodesInDoc(doc, { [id]: { name } }))
        }
        onToggleVisible={(id) => {
          const n = doc.nodes[id];
          if (n) commitDoc(updateNodesInDoc(doc, { [id]: { visible: !n.visible } }));
        }}
        onToggleLock={(id) => {
          const n = doc.nodes[id];
          if (n) commitDoc(updateNodesInDoc(doc, { [id]: { locked: !n.locked } }));
        }}
        onCreateFramePreset={handleCreateFramePreset}
        onFocusNode={focusNode}
        onInsertComponentInstance={handleInsertComponentInstance}
        onUpdateTokens={handleUpdateTokens}
        onSeedStarterTokens={handleSeedStarterTokens}
      />

      {/* Center: Infinite Figma Canvas */}
      <div
        ref={canvasRef}
        onWheel={handleWheel}
        onPointerDown={handleCanvasPointerDown}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            const worldPt = screenToWorld(e.clientX, e.clientY);
            const all = Array.from(e.dataTransfer.files);
            const svgs = all.filter(
              (f) => f.type === 'image/svg+xml' || f.name.toLowerCase().endsWith('.svg')
            );
            const raster = all.filter(
              (f) => f.type.startsWith('image/') && !svgs.includes(f)
            );
            if (svgs.length > 0) handleImportSvgFiles(svgs, worldPt);
            if (raster.length > 0) handleInsertImages(raster, worldPt);
          }
        }}
        style={{
          backgroundColor: doc.backgroundColor,
          backgroundImage:
            'radial-gradient(rgba(148,163,184,0.18) 1px, transparent 1px)',
          backgroundSize: `${Math.max(12, 24 * viewport.zoom)}px ${Math.max(
            12,
            24 * viewport.zoom
          )}px`,
          backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        }}
        className={`flex-1 relative overflow-hidden select-none ${cursorClass}`}
      >
        {/* World Transform Layer */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
            transformOrigin: '0 0',
          }}
        >
          {/* Scene Graph */}
          {doc.rootIds.map((rid) => renderNodeElement(rid))}

          {/* Pen Tool Live Bezier Preview */}
          {penDraft && penDraft.points.length > 0 && (() => {
            const pts = penDraft.points;
            const d = buildSvgPathFromPoints(pts, false);
            const last = pts[pts.length - 1];
            const previewSeg =
              penDraft.cursor && !penDraft.draggingHandle
                ? last.handleOut
                  ? `M ${last.x} ${last.y} C ${last.handleOut.x} ${last.handleOut.y} ${penDraft.cursor.x} ${penDraft.cursor.y} ${penDraft.cursor.x} ${penDraft.cursor.y}`
                  : `M ${last.x} ${last.y} L ${penDraft.cursor.x} ${penDraft.cursor.y}`
                : '';
            return (
              <svg
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  overflow: 'visible',
                  pointerEvents: 'none',
                  zIndex: 1005,
                }}
              >
                {d && (
                  <path
                    d={d}
                    fill="none"
                    stroke="#818cf8"
                    strokeWidth={2 / viewport.zoom}
                  />
                )}
                {previewSeg && (
                  <path
                    d={previewSeg}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth={1.5 / viewport.zoom}
                    strokeDasharray={`${5 / viewport.zoom} ${4 / viewport.zoom}`}
                  />
                )}
                {pts.map((pt, idx) => (
                  <g key={idx}>
                    {pt.handleIn && (
                      <>
                        <line
                          x1={pt.x}
                          y1={pt.y}
                          x2={pt.handleIn.x}
                          y2={pt.handleIn.y}
                          stroke="#38bdf8"
                          strokeWidth={1 / viewport.zoom}
                        />
                        <circle
                          cx={pt.handleIn.x}
                          cy={pt.handleIn.y}
                          r={3.5 / viewport.zoom}
                          fill="#ffffff"
                          stroke="#38bdf8"
                          strokeWidth={1.5 / viewport.zoom}
                        />
                      </>
                    )}
                    {pt.handleOut && (
                      <>
                        <line
                          x1={pt.x}
                          y1={pt.y}
                          x2={pt.handleOut.x}
                          y2={pt.handleOut.y}
                          stroke="#38bdf8"
                          strokeWidth={1 / viewport.zoom}
                        />
                        <circle
                          cx={pt.handleOut.x}
                          cy={pt.handleOut.y}
                          r={3.5 / viewport.zoom}
                          fill="#ffffff"
                          stroke="#38bdf8"
                          strokeWidth={1.5 / viewport.zoom}
                        />
                      </>
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={(idx === 0 ? 5.5 : 4.5) / viewport.zoom}
                      fill={idx === 0 ? '#ec4899' : '#ffffff'}
                      stroke="#6366f1"
                      strokeWidth={1.5 / viewport.zoom}
                    />
                  </g>
                ))}
              </svg>
            );
          })()}

          {/* Vector Edit Mode (Draggable Anchor Points & Bezier Handles) */}
          {editingVectorId && doc.nodes[editingVectorId]?.vector && (() => {
            const vNode = doc.nodes[editingVectorId];
            const v = vNode.vector!;
            const abs = getAbsolutePosition(doc, editingVectorId);
            const sx = vNode.width / Math.max(1, v.origWidth ?? vNode.width);
            const sy = vNode.height / Math.max(1, v.origHeight ?? vNode.height);
            return (
              <svg
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  overflow: 'visible',
                  zIndex: 1006,
                }}
              >
                {v.points.map((pt, idx) => {
                  const ax = abs.x + pt.x * sx;
                  const ay = abs.y + pt.y * sy;
                  const hIn = pt.handleIn
                    ? { x: abs.x + pt.handleIn.x * sx, y: abs.y + pt.handleIn.y * sy }
                    : null;
                  const hOut = pt.handleOut
                    ? { x: abs.x + pt.handleOut.x * sx, y: abs.y + pt.handleOut.y * sy }
                    : null;
                  return (
                    <g key={idx}>
                      {hIn && (
                        <>
                          <line
                            x1={ax}
                            y1={ay}
                            x2={hIn.x}
                            y2={hIn.y}
                            stroke="#e879f9"
                            strokeWidth={1.2 / viewport.zoom}
                            style={{ pointerEvents: 'none' }}
                          />
                          <circle
                            cx={hIn.x}
                            cy={hIn.y}
                            r={4.5 / viewport.zoom}
                            fill="#ffffff"
                            stroke="#e879f9"
                            strokeWidth={1.5 / viewport.zoom}
                            style={{ cursor: 'grab' }}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              vectorDragRef.current = {
                                snapshot: docRef.current,
                                nodeId: editingVectorId,
                                pointIndex: idx,
                                part: 'handleIn',
                                moved: false,
                              };
                            }}
                          />
                        </>
                      )}
                      {hOut && (
                        <>
                          <line
                            x1={ax}
                            y1={ay}
                            x2={hOut.x}
                            y2={hOut.y}
                            stroke="#e879f9"
                            strokeWidth={1.2 / viewport.zoom}
                            style={{ pointerEvents: 'none' }}
                          />
                          <circle
                            cx={hOut.x}
                            cy={hOut.y}
                            r={4.5 / viewport.zoom}
                            fill="#ffffff"
                            stroke="#e879f9"
                            strokeWidth={1.5 / viewport.zoom}
                            style={{ cursor: 'grab' }}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              vectorDragRef.current = {
                                snapshot: docRef.current,
                                nodeId: editingVectorId,
                                pointIndex: idx,
                                part: 'handleOut',
                                moved: false,
                              };
                            }}
                          />
                        </>
                      )}
                      <rect
                        x={ax - 4.5 / viewport.zoom}
                        y={ay - 4.5 / viewport.zoom}
                        width={9 / viewport.zoom}
                        height={9 / viewport.zoom}
                        rx={1.5 / viewport.zoom}
                        fill="#ffffff"
                        stroke="#c026d3"
                        strokeWidth={1.8 / viewport.zoom}
                        style={{ cursor: 'move' }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          vectorDragRef.current = {
                            snapshot: docRef.current,
                            nodeId: editingVectorId,
                            pointIndex: idx,
                            part: 'anchor',
                            moved: false,
                          };
                        }}
                      />
                    </g>
                  );
                })}
              </svg>
            );
          })()}

          {/* Live Draw Draft */}
          {drawDraft && (
            <div
              style={{
                position: 'absolute',
                left: Math.min(drawDraft.startX, drawDraft.currX),
                top: Math.min(drawDraft.startY, drawDraft.currY),
                width: Math.max(2, Math.abs(drawDraft.currX - drawDraft.startX)),
                height: Math.max(2, Math.abs(drawDraft.currY - drawDraft.startY)),
                border: `${strokeInv}px dashed #818cf8`,
                backgroundColor: 'rgba(99, 102, 241, 0.14)',
                borderRadius: drawDraft.tool === 'ellipse' ? '9999px' : 2,
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Smart Guides (Figma Magenta) */}
          {smartGuides.map((g, idx) =>
            g.orientation === 'vertical' ? (
              <div
                key={`vg-${idx}`}
                style={{
                  position: 'absolute',
                  left: g.position,
                  top: g.start,
                  width: strokeInv,
                  height: Math.max(1, g.end - g.start),
                  backgroundColor: '#ec4899',
                  pointerEvents: 'none',
                  zIndex: 999,
                }}
              />
            ) : (
              <div
                key={`hg-${idx}`}
                style={{
                  position: 'absolute',
                  left: g.start,
                  top: g.position,
                  width: Math.max(1, g.end - g.start),
                  height: strokeInv,
                  backgroundColor: '#ec4899',
                  pointerEvents: 'none',
                  zIndex: 999,
                }}
              />
            )
          )}

          {/* Selection Bounding Box + 8 Resize Handles + Rotate Handle */}
          {selectionBounds && !editingTextId && !editingVectorId && (() => {
            const isCompSelection = Boolean(
              singleSelectedNode?.isComponent || singleSelectedNode?.componentId
            );
            const selColor = isCompSelection ? '#a855f7' : '#6366f1';
            return (
            <>
              <div
                style={{
                  position: 'absolute',
                  left: selectionBounds.x,
                  top: selectionBounds.y,
                  width: selectionBounds.width,
                  height: selectionBounds.height,
                  border: `${strokeInv}px solid ${selColor}`,
                  pointerEvents: 'none',
                  zIndex: 1000,
                }}
              />

              {/* Rotate Handle (single selection) */}
              {singleSelectedNode && !singleSelectedNode.locked && (
                <>
                  <div
                    style={{
                      position: 'absolute',
                      left: selectionBounds.x + selectionBounds.width / 2 - strokeInv / 2,
                      top: selectionBounds.y - 22 / viewport.zoom,
                      width: strokeInv,
                      height: 22 / viewport.zoom,
                      backgroundColor: '#6366f1',
                      pointerEvents: 'none',
                      zIndex: 1001,
                    }}
                  />
                  <div
                    onPointerDown={(e) => beginRotate(e, singleSelectedNode.id)}
                    title="Girar (segure Shift para travar a cada 15°)"
                    style={{
                      position: 'absolute',
                      left:
                        selectionBounds.x +
                        selectionBounds.width / 2 -
                        handleSize * 0.65,
                      top:
                        selectionBounds.y -
                        26 / viewport.zoom -
                        handleSize * 0.65,
                      width: handleSize * 1.3,
                      height: handleSize * 1.3,
                      borderRadius: '9999px',
                      backgroundColor: '#ffffff',
                      border: `${strokeInv}px solid #6366f1`,
                      cursor: 'grab',
                      zIndex: 1002,
                    }}
                  />
                </>
              )}

              {/* 8 Resize Handles */}
              {resizeHandles.map((h) => (
                <div
                  key={h.id}
                  onPointerDown={(e) => beginResize(e, h.id)}
                  style={{
                    position: 'absolute',
                    left: h.x - handleSize / 2,
                    top: h.y - handleSize / 2,
                    width: handleSize,
                    height: handleSize,
                    backgroundColor: '#ffffff',
                    border: `${strokeInv}px solid #6366f1`,
                    borderRadius: 1.5 / viewport.zoom,
                    cursor: HANDLE_CURSORS[h.id],
                    zIndex: 1002,
                  }}
                />
              ))}

              {/* Dimensions Badge */}
              <div
                style={{
                  position: 'absolute',
                  left: selectionBounds.x + selectionBounds.width / 2,
                  top: selectionBounds.y + selectionBounds.height + 8 / viewport.zoom,
                  transform: `translateX(-50%) scale(${1 / viewport.zoom})`,
                  transformOrigin: 'top center',
                  pointerEvents: 'none',
                  zIndex: 1002,
                  backgroundColor: selColor,
                }}
                className="rounded-md px-1.5 py-0.5 text-[10px] font-mono font-bold text-white whitespace-nowrap shadow-md"
              >
                {Math.round(selectionBounds.width)} × {Math.round(selectionBounds.height)}
                {singleSelectedNode?.rotation
                  ? ` · ${Math.round(singleSelectedNode.rotation)}°`
                  : ''}
              </div>
            </>
            );
          })()}
        </div>

        {/* Marquee Box (Container-space) */}
        {marquee && (
          <div
            style={{
              position: 'absolute',
              left: Math.min(marquee.startX, marquee.currX),
              top: Math.min(marquee.startY, marquee.currY),
              width: Math.abs(marquee.currX - marquee.startX),
              height: Math.abs(marquee.currY - marquee.startY),
              border: '1px solid #818cf8',
              backgroundColor: 'rgba(99, 102, 241, 0.14)',
              pointerEvents: 'none',
              zIndex: 40,
            }}
          />
        )}

        {/* Empty State Helper */}
        {doc.rootIds.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="pointer-events-auto max-w-md rounded-2xl border border-slate-800/90 bg-slate-900/85 backdrop-blur-md p-6 text-center shadow-2xl">
              <p className="text-sm font-bold text-white">
                Estúdio de Design VoxFlow
              </p>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Crie Frames, formas, textos e imagens com atalhos do Figma. Todo Frame criado aqui vira automaticamente uma tela no seu Fluxo, Apresentação e PDF.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCreateFramePreset({
                      id: 'iphone-16',
                      category: 'Mobile',
                      name: 'iPhone 16',
                      width: 393,
                      height: 852,
                    })
                  }
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  + Frame Mobile
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleCreateFramePreset({
                      id: 'desktop-1440',
                      category: 'Desktop',
                      name: 'Desktop',
                      width: 1440,
                      height: 900,
                    })
                  }
                  className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  + Frame Desktop
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Top Floating Banner for Pen Tool or Vector Edit Mode */}
        {(activeTool === 'pen' || editingVectorId) && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-xl border border-fuchsia-500/40 bg-slate-900/95 backdrop-blur-md px-3.5 py-1.5 text-xs text-slate-200 shadow-xl">
            <span className="font-semibold text-fuchsia-300">
              {editingVectorId ? 'Edição Vetorial' : 'Caneta (Pen Tool)'}
            </span>
            <span className="text-slate-400 hidden sm:inline">
              {editingVectorId
                ? 'Arraste pontos e alças Bézier'
                : 'Clique para ponto, arraste para curva Bézier · Clique no ponto rosa para fechar'}
            </span>
            <button
              type="button"
              onClick={() => {
                if (editingVectorId) setEditingVectorId(null);
                else finishPenDraft(false);
              }}
              className="rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
            >
              Concluir
            </button>
          </div>
        )}

        {/* Bottom Floating Figma Toolbar */}
        <div className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 z-30">
          <DesignToolbar
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            onTriggerImageUpload={() => imageInputRef.current?.click()}
            onTriggerSvgImport={() => svgInputRef.current?.click()}
            canUndo={past.length > 0}
            canRedo={future.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            zoom={viewport.zoom}
            onZoomIn={() => zoomAtCenter(1.25)}
            onZoomOut={() => zoomAtCenter(0.8)}
            onZoomFit={fitAll}
            onZoomReset={() => setViewport((p) => ({ ...p, zoom: 1 }))}
          />
        </div>
      </div>

      {/* Right Sidebar: Properties Inspector */}
      <DesignInspectorPanel
        doc={doc}
        selectedIds={selectedIds}
        onUpdateNodes={commitNodePatches}
        onUpdateCanvasBg={(backgroundColor) =>
          commitDoc({ ...doc, backgroundColor })
        }
        onAlign={(align) =>
          commitDoc(alignSelectedNodes(doc, Array.from(selectedIds), align))
        }
        onDistribute={(axis) =>
          commitDoc(distributeSelectedNodes(doc, Array.from(selectedIds), axis))
        }
        onReorderZ={(direction) => {
          const first = Array.from(selectedIds)[0];
          if (first) commitDoc(reorderNodeZIndex(doc, first, direction));
        }}
        onGroup={() => {
          const { doc: nextDoc, groupId } = groupNodesInDoc(
            doc,
            Array.from(selectedIds)
          );
          if (groupId) {
            commitDoc(nextDoc);
            setSelectedIds(new Set([groupId]));
          }
        }}
        onUngroup={() => {
          const first = Array.from(selectedIds)[0];
          if (first) {
            const { doc: nextDoc, releasedIds } = ungroupNodeInDoc(doc, first);
            commitDoc(nextDoc);
            setSelectedIds(new Set(releasedIds));
          }
        }}
        onToggleAutoLayout={handleToggleAutoLayout}
        onResizeNodeWithConstraints={handleResizeNodeWithConstraints}
        onApplyBoolean={handleApplyBoolean}
        onEnterVectorEdit={(nodeId) => setEditingVectorId(nodeId)}
        onCreateComponent={handleCreateComponent}
        onAddVariant={handleAddVariant}
        onInsertInstance={handleInsertComponentInstance}
        onSwapVariant={handleSwapVariant}
        onDetachInstance={handleDetachInstance}
        onResetInstance={handleResetInstance}
        onFocusNode={focusNode}
        onExportSelection={handleExportSelection}
        onCopyAsSvg={handleCopyAsSvg}
        onDuplicate={() => {
          const { doc: nextDoc, newIds } = duplicateNodesInDoc(
            doc,
            Array.from(selectedIds)
          );
          commitDoc(nextDoc);
          setSelectedIds(new Set(newIds));
        }}
        onDelete={() => {
          commitDoc(deleteNodesFromDoc(doc, selectedIds));
          setSelectedIds(new Set());
        }}
        onCreateFramePreset={handleCreateFramePreset}
        onOpenInFlow={onOpenInFlow}
      />
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  ArrowLeft,
  RotateCcw,
  Eye,
  EyeOff,
  Map as MapIcon,
  MonitorPlay,
  MessageSquarePlus,
  MessageSquare,
  FileText,
  FileDown,
  Copy,
  Check,
  ChevronRight,
  CheckCircle2,
  Circle,
  Sparkles,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from 'lucide-react';
import {
  COMMENT_CATEGORY_CONFIG,
  CommentCategory,
  CommentPin,
  EDGE_KIND_CONFIG,
  HomologationStatus,
  ProtoProject,
  STATUS_CONFIG,
} from '../types/project';
import {
  CARD_WIDTH,
  computeAllEdgeGeometries,
  getScreenCardHeight,
} from '../utils/layout';
import { buildHomologationMarkdown, hasCompanyData } from '../storage/db';
import { generateId } from '../utils/imageHelpers';
import { StatusBadge } from './StatusBadge';

interface PresentationModeProps {
  project: ProtoProject;
  initialScreenId?: string;
  onUpdateScreenStatus: (screenId: string, status: HomologationStatus) => void;
  onAddCommentPin: (screenId: string, pin: CommentPin) => void;
  onToggleCommentResolved: (screenId: string, commentId: string) => void;
  onExportPdf: () => void;
  onClose: () => void;
}

const ORDERED_STATUSES: HomologationStatus[] = [
  'approved',
  'in_review',
  'changes_requested',
  'pending',
];

export const PresentationMode: React.FC<PresentationModeProps> = ({
  project,
  initialScreenId,
  onUpdateScreenStatus,
  onAddCommentPin,
  onToggleCommentResolved,
  onExportPdf,
  onClose,
}) => {
  const startScreen =
    project.screens.find((s) => s.id === initialScreenId) ||
    project.screens.find((s) => s.isStart) ||
    project.screens[0];

  const [history, setHistory] = useState<string[]>(
    startScreen ? [startScreen.id] : []
  );
  const [viewMode, setViewMode] = useState<'prototype' | 'map'>('prototype');
  const [showHotspots, setShowHotspots] = useState(true);
  const [flashHotspots, setFlashHotspots] = useState(false);
  const [showPins, setShowPins] = useState(true);
  const [addingPin, setAddingPin] = useState(false);
  const [showSidePanel, setShowSidePanel] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  // Live pin composer popup state
  const [pendingPinCoords, setPendingPinCoords] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [pinAuthor, setPinAuthor] = useState(
    () => localStorage.getItem('voxflow_author') || 'Stakeholder'
  );
  const [pinCategory, setPinCategory] = useState<CommentCategory>('ux');
  const [pinText, setPinText] = useState('');

  const imgBoxRef = useRef<HTMLDivElement>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const [mapViewport, setMapViewport] = useState({ x: 60, y: 60, zoom: 0.85 });
  const mapPanRef = useRef<{
    active: boolean;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const currentScreenId = history[history.length - 1];
  const currentScreen = project.screens.find((s) => s.id === currentScreenId);
  const visitedSet = useMemo(() => new Set(history), [history]);

  const navigateTo = (targetId: string) => {
    if (!project.screens.some((s) => s.id === targetId)) return;
    setPendingPinCoords(null);
    setAddingPin(false);
    setHistory((prev) => [...prev, targetId]);
    setViewMode('prototype');
  };

  const goBack = () => {
    if (history.length > 1) {
      setPendingPinCoords(null);
      setHistory((prev) => prev.slice(0, -1));
    }
  };

  const restartFlow = () => {
    if (!startScreen) return;
    setPendingPinCoords(null);
    setHistory([startScreen.id]);
    setViewMode('prototype');
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'Escape') {
        if (showSummary) setShowSummary(false);
        else if (addingPin || pendingPinCoords) {
          setAddingPin(false);
          setPendingPinCoords(null);
        } else {
          onClose();
        }
      } else if (e.key.toLowerCase() === 'h') {
        setShowHotspots((v) => !v);
      } else if (e.key.toLowerCase() === 'm') {
        setViewMode((v) => (v === 'prototype' ? 'map' : 'prototype'));
      } else if (e.key === 'Backspace' && history.length > 1) {
        e.preventDefault();
        goBack();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [addingPin, history.length, onClose, pendingPinCoords, showSummary]);

  const outgoingEdges = useMemo(() => {
    if (!currentScreen) return [];
    return project.edges.filter((e) => e.sourceScreenId === currentScreen.id);
  }, [currentScreen, project.edges]);

  const mapEdgeGeoms = useMemo(
    () => computeAllEdgeGeometries(project.screens, project.edges),
    [project.screens, project.edges]
  );

  const fitMapView = () => {
    const rect = mapContainerRef.current?.getBoundingClientRect();
    if (!rect || project.screens.length === 0) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    project.screens.forEach((s) => {
      const h = getScreenCardHeight(s);
      minX = Math.min(minX, s.x);
      minY = Math.min(minY, s.y);
      maxX = Math.max(maxX, s.x + CARD_WIDTH);
      maxY = Math.max(maxY, s.y + h);
    });
    const contentW = Math.max(300, maxX - minX);
    const contentH = Math.max(240, maxY - minY);
    const pad = 80;
    const zoom = Math.max(
      0.22,
      Math.min(
        1.15,
        Math.min((rect.width - pad * 2) / contentW, (rect.height - pad * 2) / contentH)
      )
    );
    setMapViewport({
      zoom,
      x: (rect.width - contentW * zoom) / 2 - minX * zoom,
      y: (rect.height - contentH * zoom) / 2 - minY * zoom,
    });
  };

  useEffect(() => {
    if (viewMode === 'map') {
      const t = window.setTimeout(fitMapView, 20);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  useEffect(() => {
    if (viewMode !== 'map') return;
    const el = mapContainerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      // Normalize delta across mouse wheels & high-DPI trackpads for fine precision
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 28;
      else if (e.deltaMode === 2) dy *= 320;
      const clampedDy = Math.max(-120, Math.min(120, dy));
      const factor = Math.exp(-clampedDy * 0.00055);
      setMapViewport((prev) => {
        const nextZoom = Math.max(0.18, Math.min(4, prev.zoom * factor));
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const wx = (mx - prev.x) / prev.zoom;
        const wy = (my - prev.y) / prev.zoom;
        return {
          zoom: nextZoom,
          x: mx - wx * nextZoom,
          y: my - wy * nextZoom,
        };
      });
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!mapPanRef.current?.active) return;
      const dx = e.clientX - mapPanRef.current.startClientX;
      const dy = e.clientY - mapPanRef.current.startClientY;
      if (Math.hypot(dx, dy) > 4) mapPanRef.current.moved = true;
      const nextX = mapPanRef.current.origX + dx;
      const nextY = mapPanRef.current.origY + dy;
      setMapViewport((v) => ({
        ...v,
        x: nextX,
        y: nextY,
      }));
    };
    const onMouseUp = () => {
      if (mapPanRef.current) mapPanRef.current.active = false;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [viewMode]);

  const zoomMapCenter = (factor: number) => {
    const rect = mapContainerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMapViewport((prev) => {
      const nextZoom = Math.max(0.18, Math.min(4, prev.zoom * factor));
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
  };

  if (!currentScreen) {
    return null;
  }

  const handleStageClick = (e: React.MouseEvent) => {
    if (addingPin) {
      const rect = imgBoxRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = Number(
        Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)).toFixed(2)
      );
      const y = Number(
        Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)).toFixed(2)
      );
      setPendingPinCoords({ x, y });
      setPinText('');
      return;
    }

    // Flash hotspots briefly if user clicks outside a hotspot (Figma-style hint)
    if (!showHotspots && currentScreen.hotspots.length > 0) {
      setFlashHotspots(true);
      setTimeout(() => setFlashHotspots(false), 750);
    }
  };

  const submitLivePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPinCoords || !pinText.trim()) return;
    localStorage.setItem('voxflow_author', pinAuthor.trim() || 'Stakeholder');
    onAddCommentPin(currentScreen.id, {
      id: generateId('cm'),
      x: pendingPinCoords.x,
      y: pendingPinCoords.y,
      author: pinAuthor.trim() || 'Stakeholder',
      text: pinText.trim(),
      category: pinCategory,
      resolved: false,
      createdAt: new Date().toISOString(),
    });
    setPendingPinCoords(null);
    setAddingPin(false);
    setShowPins(true);
    setShowSidePanel(true);
  };

  const handleCopyMarkdown = async () => {
    const md = buildHomologationMarkdown(project);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2200);
    } catch {
      alert('Não foi possível copiar automaticamente.');
    }
  };

  const approvedCount = project.screens.filter(
    (s) => s.status === 'approved'
  ).length;

  const company = hasCompanyData(project.company) ? project.company : undefined;
  const brandAccent = company?.primaryColor || '#4f46e5';
  const companyMetaParts = [
    company?.document?.trim(),
    company?.email?.trim(),
    company?.phone?.trim(),
    company?.website?.trim(),
    company?.address?.trim(),
  ].filter(Boolean) as string[];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col">
      {/* Presentation Top Bar */}
      <header
        className="h-14 shrink-0 border-b border-slate-800/90 bg-slate-950/95 backdrop-blur-md px-4 flex items-center justify-between gap-3 z-20"
        style={
          company?.primaryColor
            ? { borderBottomColor: `${brandAccent}66` }
            : undefined
        }
      >
        {/* Left: Navigation Controls & Current Screen */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-300 cursor-pointer shrink-0"
            title="Sair da apresentação (Esc)"
          >
            <X className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sair</span>
          </button>

          {company && (
            <>
              <div className="flex items-center gap-2 shrink-0 max-w-[200px]">
                {company.logoDataUrl && (
                  <div className="h-8 px-2 rounded-lg bg-white flex items-center justify-center shrink-0 shadow-sm">
                    <img
                      src={company.logoDataUrl}
                      alt={company.name || 'Logo'}
                      className="max-h-6 max-w-[84px] w-auto object-contain"
                    />
                  </div>
                )}
                {company.name && (
                  <div className="hidden md:flex flex-col leading-tight min-w-0">
                    <span className="text-xs font-bold text-white truncate">
                      {company.name}
                    </span>
                    {company.tagline && (
                      <span className="text-[10px] text-slate-400 truncate">
                        {company.tagline}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="h-5 w-px bg-slate-800 shrink-0" />
            </>
          )}

          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 overflow-hidden shrink-0">
            <button
              type="button"
              disabled={history.length <= 1}
              onClick={goBack}
              className="p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
              title="Voltar tela anterior (Backspace)"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="h-4 w-px bg-slate-800" />
            <button
              type="button"
              onClick={restartFlow}
              className="p-1.5 text-slate-300 hover:bg-slate-800 cursor-pointer"
              title="Reiniciar do início do fluxo"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <select
            value={currentScreen.id}
            onChange={(e) => navigateTo(e.target.value)}
            className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-indigo-500 max-w-[190px] sm:max-w-[260px]"
          >
            {project.screens.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </div>

        {/* Center: View Switcher + Live Homologation Status */}
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl border border-slate-800 bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('prototype')}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'prototype'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <MonitorPlay className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Protótipo</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'map'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Alternar visão geral do fluxo (M)"
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Mapa do Fluxo</span>
            </button>
          </div>

          <div className="hidden lg:flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/90 p-1">
            {ORDERED_STATUSES.map((st) => {
              const cfg = STATUS_CONFIG[st];
              const active = currentScreen.status === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => onUpdateScreenStatus(currentScreen.id, st)}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                    active
                      ? `${cfg.badgeClass} border`
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${cfg.dotClass}`} />
                  {cfg.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Presenter Tools */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowHotspots((v) => !v)}
            className={`p-2 rounded-lg border text-xs transition-colors cursor-pointer ${
              showHotspots
                ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
            }`}
            title="Mostrar/ocultar destaque dos hotspots (tecla H)"
          >
            {showHotspots ? (
              <Eye className="h-4 w-4" />
            ) : (
              <EyeOff className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setViewMode('prototype');
              setAddingPin((v) => !v);
              setPendingPinCoords(null);
            }}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              addingPin
                ? 'border-amber-400 bg-amber-500 text-slate-950'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
            title="Fixar comentário ao vivo sobre a tela"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {addingPin ? 'Clique no print...' : 'Comentar'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowSidePanel((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              showSidePanel
                ? 'border-slate-600 bg-slate-800 text-white'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
            title="Abrir notas e comentários da tela"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>{currentScreen.comments.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSummary(true)}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 px-3 py-1.5 text-xs font-bold text-emerald-300 transition-colors cursor-pointer"
            title="Ver resumo e gerar ata da homologação"
          >
            <FileText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              Ata ({approvedCount}/{project.screens.length})
            </span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex min-h-0 relative">
        {viewMode === 'prototype' ? (
          <div className="flex-1 flex flex-col min-w-0">
            {/* Interactive Screen Stage */}
            <div className="flex-1 overflow-auto flex items-center justify-center p-6 sm:p-8 bg-slate-950 relative">
              {addingPin && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 rounded-full bg-amber-500 text-slate-950 px-4 py-1.5 text-xs font-bold shadow-xl flex items-center gap-2">
                  <MessageSquarePlus className="h-4 w-4" />
                  Clique em qualquer ponto da tela para registrar o comentário
                  <button
                    type="button"
                    onClick={() => setAddingPin(false)}
                    className="ml-1 rounded-full bg-slate-950/20 hover:bg-slate-950/30 p-0.5 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div
                ref={imgBoxRef}
                onClick={handleStageClick}
                className={`relative inline-block rounded-2xl overflow-hidden shadow-2xl border border-slate-800 bg-slate-900 select-none ${
                  addingPin ? 'cursor-crosshair ring-2 ring-amber-400/70' : ''
                }`}
              >
                <img
                  src={currentScreen.imageDataUrl}
                  alt={currentScreen.title}
                  draggable={false}
                  className="block max-h-[73vh] max-w-[90vw] w-auto h-auto object-contain"
                />

                {/* Clickable Hotspots */}
                {!addingPin &&
                  currentScreen.hotspots.map((hs) => {
                    const target = project.screens.find(
                      (s) => s.id === hs.targetScreenId
                    );
                    const visible = showHotspots || flashHotspots;
                    return (
                      <button
                        key={hs.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (hs.targetScreenId) navigateTo(hs.targetScreenId);
                        }}
                        style={{
                          left: `${hs.x}%`,
                          top: `${hs.y}%`,
                          width: `${hs.width}%`,
                          height: `${hs.height}%`,
                        }}
                        className={`absolute rounded-lg transition-all cursor-pointer group ${
                          visible
                            ? 'border-2 border-indigo-400 bg-indigo-500/20 hover:bg-indigo-500/35 hotspot-pulse'
                            : 'border-2 border-transparent hover:border-indigo-400/50 hover:bg-indigo-500/15'
                        }`}
                        title={
                          target
                            ? `${hs.label} → ${target.title}`
                            : hs.label
                        }
                      >
                        {visible && (
                          <span className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-950/95 border border-indigo-400/60 px-2 py-0.5 text-[11px] font-semibold text-indigo-200 shadow-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                            {hs.label}
                            {target ? ` → ${target.title}` : ''}
                          </span>
                        )}
                      </button>
                    );
                  })}

                {/* Existing Comment Pins */}
                {showPins &&
                  currentScreen.comments.map((pin, idx) => {
                    const cat = COMMENT_CATEGORY_CONFIG[pin.category];
                    return (
                      <button
                        key={pin.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowSidePanel(true);
                        }}
                        style={{
                          left: `${pin.x}%`,
                          top: `${pin.y}%`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className={`absolute z-20 h-7 w-7 rounded-full border-2 border-white text-xs font-extrabold text-white shadow-lg flex items-center justify-center cursor-pointer hover:scale-115 transition-transform ${
                          pin.resolved ? 'bg-slate-600 opacity-65' : cat.pinBg
                        }`}
                        title={`${pin.author}: ${pin.text}`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}

                {/* Pending Live Pin Marker */}
                {pendingPinCoords && (
                  <div
                    style={{
                      left: `${pendingPinCoords.x}%`,
                      top: `${pendingPinCoords.y}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className="absolute z-30 h-7 w-7 rounded-full bg-amber-400 border-2 border-white shadow-xl animate-bounce pointer-events-none"
                  />
                )}
              </div>

              {/* Floating Live Comment Composer Modal */}
              {pendingPinCoords && (
                <form
                  onSubmit={submitLivePin}
                  className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 w-[360px] max-w-[92vw] rounded-2xl border border-amber-500/50 bg-slate-900/95 backdrop-blur-xl shadow-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                      Novo Comentário de Homologação
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingPinCoords(null)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={pinAuthor}
                      onChange={(e) => setPinAuthor(e.target.value)}
                      placeholder="Seu nome / área"
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                    />
                    <select
                      value={pinCategory}
                      onChange={(e) =>
                        setPinCategory(e.target.value as CommentCategory)
                      }
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                    >
                      {(
                        Object.keys(COMMENT_CATEGORY_CONFIG) as CommentCategory[]
                      ).map((k) => (
                        <option key={k} value={k}>
                          {COMMENT_CATEGORY_CONFIG[k].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    autoFocus
                    required
                    rows={3}
                    value={pinText}
                    onChange={(e) => setPinText(e.target.value)}
                    placeholder="Anote o feedback, ajuste ou validação discutida na reunião..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-400 resize-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingPinCoords(null)}
                      className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 cursor-pointer"
                    >
                      Salvar Pin
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Bottom Outgoing Flows & Breadcrumb Dock */}
            <div className="shrink-0 border-t border-slate-800/90 bg-slate-900/80 backdrop-blur-md px-5 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-400 overflow-x-auto max-w-full">
                <span className="font-semibold text-slate-500 shrink-0">
                  Caminho:
                </span>
                {history.slice(-4).map((id, i, arr) => {
                  const s = project.screens.find((sc) => sc.id === id);
                  const isLast = i === arr.length - 1;
                  return (
                    <React.Fragment key={`${id}-${i}`}>
                      <span
                        className={`truncate max-w-[140px] ${
                          isLast ? 'text-white font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {s?.title}
                      </span>
                      {!isLast && (
                        <ChevronRight className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>

              {/* Next Step Pills */}
              <div className="flex items-center gap-2 flex-wrap">
                {outgoingEdges.length > 0 ? (
                  <>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Próximas telas:
                    </span>
                    {outgoingEdges.map((edge) => {
                      const target = project.screens.find(
                        (s) => s.id === edge.targetScreenId
                      );
                      if (!target) return null;
                      const cfg = EDGE_KIND_CONFIG[edge.kind];
                      return (
                        <button
                          key={edge.id}
                          type="button"
                          onClick={() => navigateTo(target.id)}
                          className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-transform hover:scale-105 cursor-pointer ${cfg.labelBg}`}
                        >
                          <span>{edge.label || target.title}</span>
                          <ChevronRight className="h-3.5 w-3.5 opacity-75" />
                        </button>
                      );
                    })}
                  </>
                ) : (
                  <span className="text-xs text-slate-500 italic">
                    Fim deste caminho — use Voltar ou o Mapa do Fluxo
                  </span>
                )}
              </div>

              {company && (company.name || companyMetaParts.length > 0) && (
                <div className="w-full pt-2 mt-0.5 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: brandAccent }}
                    />
                    <span className="font-semibold text-slate-200 truncate">
                      {company.name || project.name}
                    </span>
                    {company.tagline && (
                      <span className="text-slate-500 hidden sm:inline truncate">
                        — {company.tagline}
                      </span>
                    )}
                  </div>
                  {companyMetaParts.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-400">
                      {companyMetaParts.map((part, idx) => (
                        <span key={idx}>{part}</span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* FLOW MAP OVERVIEW MODE (Interactive Pan + Crisp Screen-Space Zoom) */
          <div
            ref={mapContainerRef}
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              mapPanRef.current = {
                active: true,
                moved: false,
                startClientX: e.clientX,
                startClientY: e.clientY,
                origX: mapViewport.x,
                origY: mapViewport.y,
              };
            }}
            className="flex-1 relative overflow-hidden bg-slate-950 canvas-dot-grid select-none cursor-grab active:cursor-grabbing"
            style={{
              backgroundPosition: `${mapViewport.x}px ${mapViewport.y}px`,
              backgroundSize: `${Math.max(12, 26 * mapViewport.zoom)}px ${Math.max(12, 26 * mapViewport.zoom)}px`,
            }}
          >
            {/* Top floating info bar */}
            <div className="absolute top-4 left-4 z-30 pointer-events-none">
              <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2 shadow-xl">
                <h2 className="text-xs font-bold text-white flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                  Mapa do Fluxo — Use o scroll para dar zoom ou clique em uma tela
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Tela atual em roxo · Caminho já percorrido em esmeralda
                </p>
              </div>
            </div>

            {company && (
              <div className="absolute top-4 right-4 z-30 pointer-events-none hidden sm:flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2 shadow-xl">
                {company.logoDataUrl && (
                  <div className="h-8 px-2 rounded-lg bg-white flex items-center justify-center shrink-0">
                    <img
                      src={company.logoDataUrl}
                      alt={company.name || 'Logo'}
                      className="max-h-6 max-w-[80px] object-contain"
                    />
                  </div>
                )}
                <div className="leading-tight">
                  {company.name && (
                    <div className="text-xs font-bold text-white">
                      {company.name}
                    </div>
                  )}
                  {(company.website || company.email || company.tagline) && (
                    <div className="text-[10px] text-slate-400">
                      {company.website || company.email || company.tagline}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Crisp Vector SVG Edges */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
              <defs>
                {(['primary', 'alternative', 'error'] as const).map((kind) => (
                  <marker
                    key={kind}
                    id={`map-arrow-${kind}`}
                    viewBox="0 0 12 12"
                    refX="10"
                    refY="6"
                    markerWidth="8"
                    markerHeight="8"
                    orient="auto"
                  >
                    <path
                      d="M 0 1.5 L 11 6 L 0 10.5 z"
                      fill={EDGE_KIND_CONFIG[kind].stroke}
                    />
                  </marker>
                ))}
              </defs>
              <g
                transform={`translate(${mapViewport.x}, ${mapViewport.y}) scale(${mapViewport.zoom})`}
              >
                {project.edges.map((edge) => {
                  const geom = mapEdgeGeoms.get(edge.id);
                  if (!geom) return null;
                  const cfg = EDGE_KIND_CONFIG[edge.kind];
                  const isActiveEdge =
                    edge.sourceScreenId === currentScreen.id ||
                    edge.targetScreenId === currentScreen.id;
                  return (
                    <g key={edge.id} style={{ opacity: isActiveEdge ? 1 : 0.45 }}>
                      <path
                        d={geom.path}
                        fill="none"
                        stroke="#020617"
                        strokeWidth={5.5}
                      />
                      <path
                        d={geom.path}
                        fill="none"
                        stroke={cfg.stroke}
                        strokeWidth={isActiveEdge ? 2.8 : 2.1}
                        strokeDasharray={cfg.dashed ? '7 5' : undefined}
                        markerEnd={`url(#map-arrow-${edge.kind})`}
                      />
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* Native Screen-Space Sharp Cards */}
            {project.screens.map((s) => {
              const mz = mapViewport.zoom;
              const isCurr = s.id === currentScreen.id;
              const isVisited = visitedSet.has(s.id);
              const cardW = CARD_WIDTH * mz;
              const cardH = getScreenCardHeight(s) * mz;
              const headerH = Math.max(24, Math.min(44, 38 * mz));
              const pad = Math.max(4, Math.min(10, 8 * mz));
              const imgH = Math.max(24, cardH - headerH - pad * 2);

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    if (mapPanRef.current?.moved) return;
                    navigateTo(s.id);
                  }}
                  style={{
                    left: s.x * mz + mapViewport.x,
                    top: s.y * mz + mapViewport.y,
                    width: cardW,
                    height: cardH,
                    padding: pad,
                  }}
                  className={`absolute text-left rounded-2xl border bg-slate-900 flex flex-col transition-shadow cursor-pointer ${
                    isCurr
                      ? 'border-indigo-400 ring-4 ring-indigo-500/40 shadow-2xl z-20'
                      : isVisited
                        ? 'border-emerald-500/50 ring-1 ring-emerald-500/30 z-10'
                        : 'border-slate-800 hover:border-slate-600 z-10'
                  }`}
                >
                  <div
                    style={{ height: headerH - pad }}
                    className="shrink-0 flex items-center justify-between gap-2 w-full mb-1"
                  >
                    <span
                      style={{
                        fontSize: `${Math.max(10, Math.min(14, 12 * Math.sqrt(mz)))}px`,
                      }}
                      className="font-bold text-white truncate"
                    >
                      {s.title}
                    </span>
                    {mz >= 0.55 && <StatusBadge status={s.status} compact />}
                  </div>
                  <div
                    style={{ height: imgH }}
                    className="w-full rounded-lg overflow-hidden bg-slate-950 border border-slate-800"
                  >
                    <img
                      src={s.imageDataUrl}
                      alt={s.title}
                      draggable={false}
                      className="w-full h-full object-contain"
                    />
                  </div>
                </button>
              );
            })}

            {/* Crisp Screen-Space Edge Labels (anti-collision resolved) */}
            {mapViewport.zoom >= 0.35 &&
              project.edges.map((edge) => {
                const geom = mapEdgeGeoms.get(edge.id);
                if (!geom || !edge.label) return null;
                const cfg = EDGE_KIND_CONFIG[edge.kind];
                return (
                  <span
                    key={`map-lbl-${edge.id}`}
                    style={{
                      left: geom.labelX * mapViewport.zoom + mapViewport.x,
                      top: geom.labelY * mapViewport.zoom + mapViewport.y,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`absolute z-20 rounded-full border px-2 py-0.5 text-[10px] font-semibold pointer-events-none max-w-[165px] truncate shadow ${cfg.labelBg}`}
                  >
                    {edge.label}
                  </span>
                );
              })}

            {/* Map Zoom Controls */}
            <div
              onMouseDown={(e) => e.stopPropagation()}
              className="absolute bottom-4 left-4 z-30 flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/95 p-1 shadow-xl"
            >
              <button
                type="button"
                onClick={() => zoomMapCenter(1 / 1.12)}
                className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                title="Diminuir zoom"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="px-2 text-xs font-mono text-slate-300 min-w-[52px] text-center">
                {Math.round(mapViewport.zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => zoomMapCenter(1.12)}
                className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                title="Aumentar zoom (até 400%)"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <div className="h-4 w-px bg-slate-800 mx-0.5" />
              <button
                type="button"
                onClick={fitMapView}
                className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                title="Ajustar todas as telas na visualização"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Collapsible Right Presenter Notes & Comments Drawer */}
        {showSidePanel && (
          <aside className="w-[340px] shrink-0 border-l border-slate-800 bg-slate-900/95 flex flex-col z-20">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Notas & Comentários
              </span>
              <button
                type="button"
                onClick={() => setShowSidePanel(false)}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Mobile/tablet status selector */}
              <div className="lg:hidden space-y-1.5">
                <span className="text-[11px] font-bold uppercase text-slate-400">
                  Status desta tela
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {ORDERED_STATUSES.map((st) => {
                    const cfg = STATUS_CONFIG[st];
                    const active = currentScreen.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => onUpdateScreenStatus(currentScreen.id, st)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          active
                            ? cfg.badgeClass
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        {cfg.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Notas da Tela
                </h4>
                <p className="text-xs text-slate-300 leading-relaxed rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  {currentScreen.description ||
                    'Nenhuma nota cadastrada para esta tela.'}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Pins de Homologação ({currentScreen.comments.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowPins((v) => !v)}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer"
                  >
                    {showPins ? 'Ocultar pins' : 'Mostrar pins'}
                  </button>
                </div>

                {currentScreen.comments.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    Nenhum comentário registrado nesta tela. Clique em "Comentar" no
                    topo para fixar um pin.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {currentScreen.comments.map((pin, idx) => {
                      const cat = COMMENT_CATEGORY_CONFIG[pin.category];
                      return (
                        <div
                          key={pin.id}
                          className={`rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-1.5 ${
                            pin.resolved ? 'opacity-60' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`h-5 w-5 rounded-full text-[11px] font-bold text-white flex items-center justify-center ${
                                  pin.resolved ? 'bg-slate-600' : cat.pinBg
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <span className="text-xs font-bold text-slate-200">
                                {pin.author}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onToggleCommentResolved(currentScreen.id, pin.id)
                              }
                              className="text-slate-400 hover:text-emerald-400 cursor-pointer"
                              title={
                                pin.resolved
                                  ? 'Reabrir comentário'
                                  : 'Marcar como resolvido'
                              }
                            >
                              {pin.resolved ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                              ) : (
                                <Circle className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cat.colorClass}`}
                          >
                            {cat.label}
                          </span>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {pin.text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Homologation Summary / Ata Modal */}
      {showSummary && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowSummary(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {company?.logoDataUrl && (
                  <div className="h-10 px-2.5 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm">
                    <img
                      src={company.logoDataUrl}
                      alt={company.name || 'Logo'}
                      className="max-h-7 max-w-[96px] object-contain"
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white truncate">
                    Resumo da Homologação — {project.name}
                  </h3>
                  {company ? (
                    <p className="text-xs text-slate-400 mt-0.5 truncate">
                      {[company.name, ...companyMetaParts].filter(Boolean).join(' · ')}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400 mt-0.5">
                      Status consolidado de todas as telas e apontamentos da sessão
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSummary(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Metrics Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {ORDERED_STATUSES.map((st) => {
                  const count = project.screens.filter(
                    (s) => s.status === st
                  ).length;
                  const cfg = STATUS_CONFIG[st];
                  return (
                    <div
                      key={st}
                      className="rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <span className={`h-2 w-2 rounded-full ${cfg.dotClass}`} />
                        {cfg.label}
                      </div>
                      <div className="text-2xl font-extrabold text-white mt-1">
                        {count}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Screen Breakdown */}
              <div className="space-y-2">
                {project.screens.map((s) => {
                  const openPins = s.comments.filter((c) => !c.resolved);
                  return (
                    <div
                      key={s.id}
                      onClick={() => {
                        setShowSummary(false);
                        navigateTo(s.id);
                      }}
                      className="rounded-xl border border-slate-800 bg-slate-950/60 hover:border-slate-700 p-3 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">
                          {s.title}
                        </span>
                        <StatusBadge status={s.status} />
                      </div>
                      {openPins.length > 0 && (
                        <ul className="mt-2 space-y-1 pl-3 border-l-2 border-amber-500/40">
                          {openPins.map((p) => (
                            <li key={p.id} className="text-xs text-slate-300">
                              <strong className="text-amber-300">
                                [{COMMENT_CATEGORY_CONFIG[p.category].label}]
                              </strong>{' '}
                              {p.author}: {p.text}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/50 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-400">
                Pronto para enviar no Jira, Teams, Slack ou e-mail
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onExportPdf}
                  className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 px-3.5 py-2 text-xs font-bold text-rose-200 cursor-pointer"
                >
                  <FileDown className="h-4 w-4 text-rose-400" />
                  Exportar PDF
                </button>
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {copiedReport ? (
                    <>
                      <Check className="h-4 w-4" />
                      Ata copiada!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copiar Ata em Markdown
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

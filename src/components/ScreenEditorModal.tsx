import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  MousePointerClick,
  MessageSquarePlus,
  Settings2,
  Trash2,
  CheckCircle2,
  Circle,
  Play,
  Flag,
  Image as ImageIcon,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  COMMENT_CATEGORY_CONFIG,
  CommentCategory,
  CommentPin,
  EDGE_KIND_CONFIG,
  FlowEdgeKind,
  Hotspot,
  ScreenNode,
} from '../types/project';
import { generateId, readImageFile } from '../utils/imageHelpers';
import { StatusBadge, StatusSelector } from './StatusBadge';

interface ScreenEditorModalProps {
  screen: ScreenNode;
  allScreens: ScreenNode[];
  initialTab?: 'hotspots' | 'comments' | 'details';
  onUpdateScreen: (updated: ScreenNode) => void;
  onSetStartScreen: (screenId: string) => void;
  onSwitchScreen: (screenId: string) => void;
  onPresentFromHere: (screenId: string) => void;
  onClose: () => void;
}

export const ScreenEditorModal: React.FC<ScreenEditorModalProps> = ({
  screen,
  allScreens,
  initialTab = 'hotspots',
  onUpdateScreen,
  onSetStartScreen,
  onSwitchScreen,
  onPresentFromHere,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'hotspots' | 'comments' | 'details'>(
    initialTab
  );
  const [tool, setTool] = useState<'hotspot' | 'comment'>(
    initialTab === 'comments' ? 'comment' : 'hotspot'
  );
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(
    screen.hotspots[0]?.id ?? null
  );
  const [selectedCommentId, setSelectedCommentId] = useState<string | null>(
    screen.comments[0]?.id ?? null
  );
  const [defaultAuthor, setDefaultAuthor] = useState<string>(
    () => localStorage.getItem('protoflow_author') || 'Revisor'
  );

  // Draft hotspot while drawing
  const [draftRect, setDraftRect] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  // Moving or resizing existing hotspot
  const hotspotDragRef = useRef<{
    mode: 'move' | 'resize';
    hotspotId: string;
    startClientX: number;
    startClientY: number;
    orig: { x: number; y: number; width: number; height: number };
    stageW: number;
    stageH: number;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const replaceImgRef = useRef<HTMLInputElement>(null);

  const otherScreens = allScreens.filter((s) => s.id !== screen.id);
  const currentIndex = allScreens.findIndex((s) => s.id === screen.id);

  useEffect(() => {
    setSelectedHotspotId(screen.hotspots[0]?.id ?? null);
    setSelectedCommentId(screen.comments[0]?.id ?? null);
  }, [screen.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const clientToPercent = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  // Global mouse move/up for drawing, moving, or resizing hotspots
  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (hotspotDragRef.current) {
        const d = hotspotDragRef.current;
        const dxPct = ((e.clientX - d.startClientX) / d.stageW) * 100;
        const dyPct = ((e.clientY - d.startClientY) / d.stageH) * 100;

        onUpdateScreen({
          ...screen,
          hotspots: screen.hotspots.map((hs) => {
            if (hs.id !== d.hotspotId) return hs;
            if (d.mode === 'move') {
              const nx = Math.max(0, Math.min(100 - d.orig.width, d.orig.x + dxPct));
              const ny = Math.max(0, Math.min(100 - d.orig.height, d.orig.y + dyPct));
              return { ...hs, x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)) };
            } else {
              const nw = Math.max(3, Math.min(100 - d.orig.x, d.orig.width + dxPct));
              const nh = Math.max(3, Math.min(100 - d.orig.y, d.orig.height + dyPct));
              return {
                ...hs,
                width: Number(nw.toFixed(2)),
                height: Number(nh.toFixed(2)),
              };
            }
          }),
        });
        return;
      }

      if (draftRect) {
        const pt = clientToPercent(e.clientX, e.clientY);
        setDraftRect((prev) => (prev ? { ...prev, currX: pt.x, currY: pt.y } : null));
      }
    };

    const handleUp = () => {
      if (hotspotDragRef.current) {
        hotspotDragRef.current = null;
      }
      if (draftRect) {
        const x = Math.min(draftRect.startX, draftRect.currX);
        const y = Math.min(draftRect.startY, draftRect.currY);
        const width = Math.abs(draftRect.currX - draftRect.startX);
        const height = Math.abs(draftRect.currY - draftRect.startY);

        if (width >= 2 && height >= 2) {
          const defaultTarget =
            allScreens[currentIndex + 1]?.id || otherScreens[0]?.id || '';
          const newHs: Hotspot = {
            id: generateId('hs'),
            label: defaultTarget
              ? `Ir para ${allScreens.find((s) => s.id === defaultTarget)?.title || 'próxima tela'}`
              : 'Nova área clicável',
            x: Number(x.toFixed(2)),
            y: Number(y.toFixed(2)),
            width: Number(width.toFixed(2)),
            height: Number(height.toFixed(2)),
            targetScreenId: defaultTarget,
            edgeKind: 'primary',
          };
          onUpdateScreen({
            ...screen,
            hotspots: [...screen.hotspots, newHs],
          });
          setSelectedHotspotId(newHs.id);
          setActiveTab('hotspots');
        }
        setDraftRect(null);
      }
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [allScreens, currentIndex, draftRect, onUpdateScreen, otherScreens, screen]);

  const handleStageMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const pt = clientToPercent(e.clientX, e.clientY);

    if (tool === 'hotspot') {
      setDraftRect({
        startX: pt.x,
        startY: pt.y,
        currX: pt.x,
        currY: pt.y,
      });
    } else if (tool === 'comment') {
      const newPin: CommentPin = {
        id: generateId('cm'),
        x: Number(pt.x.toFixed(2)),
        y: Number(pt.y.toFixed(2)),
        author: defaultAuthor || 'Revisor',
        text: '',
        category: 'ux',
        resolved: false,
        createdAt: new Date().toISOString(),
      };
      onUpdateScreen({
        ...screen,
        comments: [...screen.comments, newPin],
      });
      setSelectedCommentId(newPin.id);
      setActiveTab('comments');
    }
  };

  const updateHotspot = (hotspotId: string, patch: Partial<Hotspot>) => {
    onUpdateScreen({
      ...screen,
      hotspots: screen.hotspots.map((hs) =>
        hs.id === hotspotId ? { ...hs, ...patch } : hs
      ),
    });
  };

  const deleteHotspot = (hotspotId: string) => {
    onUpdateScreen({
      ...screen,
      hotspots: screen.hotspots.filter((hs) => hs.id !== hotspotId),
    });
    if (selectedHotspotId === hotspotId) setSelectedHotspotId(null);
  };

  const updateComment = (commentId: string, patch: Partial<CommentPin>) => {
    if (patch.author !== undefined) {
      setDefaultAuthor(patch.author);
      localStorage.setItem('protoflow_author', patch.author);
    }
    onUpdateScreen({
      ...screen,
      comments: screen.comments.map((c) =>
        c.id === commentId ? { ...c, ...patch } : c
      ),
    });
  };

  const deleteComment = (commentId: string) => {
    onUpdateScreen({
      ...screen,
      comments: screen.comments.filter((c) => c.id !== commentId),
    });
    if (selectedCommentId === commentId) setSelectedCommentId(null);
  };

  const handleReplaceImage = async (file: File) => {
    try {
      const loaded = await readImageFile(file);
      onUpdateScreen({
        ...screen,
        imageDataUrl: loaded.dataUrl,
        imageWidth: loaded.width,
        imageHeight: loaded.height,
      });
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erro ao trocar imagem');
    }
  };

  const selectedHotspot =
    screen.hotspots.find((h) => h.id === selectedHotspotId) || null;
  const selectedComment =
    screen.comments.find((c) => c.id === selectedCommentId) || null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col">
      {/* Top Studio Header */}
      <div className="h-14 shrink-0 border-b border-slate-800 bg-slate-950 px-4 flex items-center justify-between gap-3">
        {/* Left: Screen Switcher & Title */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            Voltar ao Fluxo
          </button>

          <div className="h-5 w-px bg-slate-800 mx-1" />

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentIndex <= 0}
              onClick={() => onSwitchScreen(allScreens[currentIndex - 1].id)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
              title="Tela anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-mono text-slate-400">
              {currentIndex + 1}/{allScreens.length}
            </span>
            <button
              type="button"
              disabled={currentIndex >= allScreens.length - 1}
              onClick={() => onSwitchScreen(allScreens[currentIndex + 1].id)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
              title="Próxima tela"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <input
            value={screen.title}
            onChange={(e) =>
              onUpdateScreen({ ...screen, title: e.target.value })
            }
            className="bg-transparent hover:bg-slate-900 focus:bg-slate-900 border border-transparent focus:border-indigo-500 rounded-lg px-2.5 py-1 text-sm font-bold text-white outline-none w-48 sm:w-64 truncate"
          />
        </div>

        {/* Center: Interactive Tool Switcher */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => {
              setTool('hotspot');
              setActiveTab('hotspots');
            }}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              tool === 'hotspot'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            Desenhar Hotspot
          </button>
          <button
            type="button"
            onClick={() => {
              setTool('comment');
              setActiveTab('comments');
            }}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              tool === 'comment'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            Fixar Pin de Comentário
          </button>
        </div>

        {/* Right: Present & Close */}
        <div className="flex items-center gap-2 shrink-0">
          <StatusBadge status={screen.status} />
          <button
            type="button"
            onClick={() => onPresentFromHere(screen.id)}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Testar Tela
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            title="Fechar (Esc)"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 flex min-h-0">
        {/* Left/Center Interactive Screenshot Canvas */}
        <div className="flex-1 bg-slate-950 canvas-dot-grid overflow-auto flex flex-col items-center justify-center p-6 sm:p-10 relative">
          <div className="mb-3 text-xs text-slate-400 bg-slate-900/90 border border-slate-800 rounded-full px-3.5 py-1.5">
            {tool === 'hotspot' ? (
              <span>
                <strong className="text-indigo-300">Modo Hotspot:</strong> Clique e
                arraste sobre qualquer botão ou área do print para ligar a outra tela.
              </span>
            ) : (
              <span>
                <strong className="text-amber-300">Modo Comentário:</strong> Clique
                em qualquer ponto do print para fixar um pin numerado de homologação.
              </span>
            )}
          </div>

          <div
            ref={stageRef}
            onMouseDown={handleStageMouseDown}
            className={`relative inline-block max-w-full shadow-2xl rounded-xl overflow-hidden border border-slate-700/80 select-none ${
              tool === 'hotspot' ? 'cursor-crosshair' : 'cursor-cell'
            }`}
          >
            <img
              src={screen.imageDataUrl}
              alt={screen.title}
              draggable={false}
              className="block max-h-[74vh] max-w-[68vw] w-auto h-auto object-contain"
            />

            {/* Existing Hotspots */}
            {screen.hotspots.map((hs, idx) => {
              const isSelected = hs.id === selectedHotspotId;
              const targetTitle = allScreens.find(
                (s) => s.id === hs.targetScreenId
              )?.title;
              return (
                <div
                  key={hs.id}
                  style={{
                    left: `${hs.x}%`,
                    top: `${hs.y}%`,
                    width: `${hs.width}%`,
                    height: `${hs.height}%`,
                  }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setSelectedHotspotId(hs.id);
                    setActiveTab('hotspots');
                    if (tool !== 'hotspot') return;
                    const rect = stageRef.current?.getBoundingClientRect();
                    if (!rect) return;
                    hotspotDragRef.current = {
                      mode: 'move',
                      hotspotId: hs.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      orig: {
                        x: hs.x,
                        y: hs.y,
                        width: hs.width,
                        height: hs.height,
                      },
                      stageW: rect.width,
                      stageH: rect.height,
                    };
                  }}
                  className={`absolute rounded-md border-2 transition-colors group ${
                    isSelected
                      ? 'border-indigo-400 bg-indigo-500/30 ring-2 ring-white/60 z-20 cursor-move'
                      : 'border-indigo-400/75 bg-indigo-500/18 hover:bg-indigo-500/28 z-10 cursor-pointer'
                  }`}
                >
                  <div className="absolute -top-6 left-0 whitespace-nowrap rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow flex items-center gap-1 pointer-events-none">
                    <span>#{idx + 1}</span>
                    {targetTitle && (
                      <>
                        <ArrowRight className="h-2.5 w-2.5" />
                        <span className="max-w-[140px] truncate">{targetTitle}</span>
                      </>
                    )}
                  </div>

                  {/* Resize Handle */}
                  {isSelected && tool === 'hotspot' && (
                    <div
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        const rect = stageRef.current?.getBoundingClientRect();
                        if (!rect) return;
                        hotspotDragRef.current = {
                          mode: 'resize',
                          hotspotId: hs.id,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          orig: {
                            x: hs.x,
                            y: hs.y,
                            width: hs.width,
                            height: hs.height,
                          },
                          stageW: rect.width,
                          stageH: rect.height,
                        };
                      }}
                      className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 rounded-sm bg-white border-2 border-indigo-600 cursor-nwse-resize shadow"
                    />
                  )}
                </div>
              );
            })}

            {/* Draft Hotspot Rectangle */}
            {draftRect && (
              <div
                style={{
                  left: `${Math.min(draftRect.startX, draftRect.currX)}%`,
                  top: `${Math.min(draftRect.startY, draftRect.currY)}%`,
                  width: `${Math.abs(draftRect.currX - draftRect.startX)}%`,
                  height: `${Math.abs(draftRect.currY - draftRect.startY)}%`,
                }}
                className="absolute rounded-md border-2 border-dashed border-indigo-300 bg-indigo-500/25 pointer-events-none z-30"
              />
            )}

            {/* Comment Pins */}
            {screen.comments.map((pin, idx) => {
              const isSelected = pin.id === selectedCommentId;
              const cat = COMMENT_CATEGORY_CONFIG[pin.category];
              return (
                <button
                  key={pin.id}
                  type="button"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedCommentId(pin.id);
                    setActiveTab('comments');
                  }}
                  style={{
                    left: `${pin.x}%`,
                    top: `${pin.y}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className={`absolute z-30 h-7 w-7 rounded-full border-2 border-white text-xs font-extrabold text-white shadow-lg flex items-center justify-center transition-transform cursor-pointer ${
                    pin.resolved ? 'bg-slate-600 opacity-70' : cat.pinBg
                  } ${isSelected ? 'scale-125 ring-4 ring-white/40' : 'hover:scale-110'}`}
                  title={pin.text || 'Pin de comentário'}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Inspector Panel */}
        <aside className="w-[360px] shrink-0 border-l border-slate-800 bg-slate-900/95 flex flex-col">
          {/* Tabs */}
          <div className="grid grid-cols-3 border-b border-slate-800 bg-slate-950/60 p-1.5 gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('hotspots');
                setTool('hotspot');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'hotspots'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <MousePointerClick className="h-3.5 w-3.5 text-indigo-400" />
              Hotspots ({screen.hotspots.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('comments');
                setTool('comment');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'comments'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <MessageSquarePlus className="h-3.5 w-3.5 text-amber-400" />
              Pins ({screen.comments.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'details'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5 text-slate-400" />
              Tela
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {/* HOTSPOTS TAB */}
            {activeTab === 'hotspots' && (
              <>
                {screen.hotspots.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/50 p-5 text-center">
                    <MousePointerClick className="h-8 w-8 text-indigo-400 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-200">
                      Nenhum hotspot criado ainda
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Arraste um retângulo sobre um botão ou link no print à esquerda
                      para torná-lo clicável na apresentação.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Áreas clicáveis desta tela
                    </p>
                    {screen.hotspots.map((hs, idx) => {
                      const target = allScreens.find(
                        (s) => s.id === hs.targetScreenId
                      );
                      const isSel = hs.id === selectedHotspotId;
                      return (
                        <button
                          key={hs.id}
                          type="button"
                          onClick={() => setSelectedHotspotId(hs.id)}
                          className={`w-full text-left rounded-xl border p-2.5 transition-all cursor-pointer flex items-center justify-between gap-2 ${
                            isSel
                              ? 'border-indigo-500 bg-indigo-500/15'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              #{idx + 1} · {hs.label || 'Sem rótulo'}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              Destino:{' '}
                              <span className="text-indigo-300 font-medium">
                                {target?.title || 'Não vinculado'}
                              </span>
                            </div>
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedHotspot && (
                  <div className="rounded-xl border border-indigo-500/35 bg-slate-950/75 p-4 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
                        Configurar Hotspot
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteHotspot(selectedHotspot.id)}
                        className="p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        title="Excluir hotspot"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Ação / Rótulo (aparece na seta do fluxo)
                      </label>
                      <input
                        value={selectedHotspot.label}
                        onChange={(e) =>
                          updateHotspot(selectedHotspot.id, {
                            label: e.target.value,
                          })
                        }
                        placeholder="Ex: Clicar em Confirmar Pedido"
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Tela de destino
                      </label>
                      <select
                        value={selectedHotspot.targetScreenId}
                        onChange={(e) =>
                          updateHotspot(selectedHotspot.id, {
                            targetScreenId: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                      >
                        <option value="">-- Selecione a tela de destino --</option>
                        {otherScreens.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                          </option>
                        ))}
                      </select>

                      {selectedHotspot.targetScreenId && (
                        <div className="mt-2 rounded-lg overflow-hidden border border-slate-800 bg-slate-950 p-1.5 flex items-center gap-2.5">
                          <img
                            src={
                              allScreens.find(
                                (s) => s.id === selectedHotspot.targetScreenId
                              )?.imageDataUrl
                            }
                            alt="Preview destino"
                            className="h-11 w-16 object-cover rounded bg-slate-900 shrink-0"
                          />
                          <span className="text-[11px] text-slate-300 truncate">
                            {
                              allScreens.find(
                                (s) => s.id === selectedHotspot.targetScreenId
                              )?.title
                            }
                          </span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Estilo da seta no fluxo
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['primary', 'alternative', 'error'] as FlowEdgeKind[]).map(
                          (k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() =>
                                updateHotspot(selectedHotspot.id, { edgeKind: k })
                              }
                              className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer ${
                                selectedHotspot.edgeKind === k
                                  ? `${EDGE_KIND_CONFIG[k].labelBg} ring-1 ring-white/40`
                                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {k === 'primary'
                                ? 'Principal'
                                : k === 'alternative'
                                  ? 'Alternativo'
                                  : 'Erro'}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* COMMENTS TAB */}
            {activeTab === 'comments' && (
              <>
                {screen.comments.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/50 p-5 text-center">
                    <MessageSquarePlus className="h-8 w-8 text-amber-400 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-200">
                      Sem comentários nesta tela
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Clique em qualquer ponto do print à esquerda para fixar um pin de
                      feedback ou dúvida de homologação.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {screen.comments.map((pin, idx) => {
                      const cat = COMMENT_CATEGORY_CONFIG[pin.category];
                      const isSel = pin.id === selectedCommentId;
                      return (
                        <div
                          key={pin.id}
                          onClick={() => setSelectedCommentId(pin.id)}
                          className={`rounded-xl border p-3 transition-all cursor-pointer space-y-2 ${
                            isSel
                              ? 'border-amber-500/60 bg-slate-950/90 ring-1 ring-amber-500/30'
                              : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'
                          } ${pin.resolved ? 'opacity-65' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`h-5 w-5 rounded-full text-[11px] font-bold text-white flex items-center justify-center shrink-0 ${
                                  pin.resolved ? 'bg-slate-600' : cat.pinBg
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cat.colorClass}`}
                              >
                                {cat.label}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateComment(pin.id, {
                                    resolved: !pin.resolved,
                                  });
                                }}
                                className={`p-1 rounded-md transition-colors cursor-pointer ${
                                  pin.resolved
                                    ? 'text-emerald-400 hover:bg-emerald-500/15'
                                    : 'text-slate-400 hover:text-emerald-400 hover:bg-slate-800'
                                }`}
                                title={
                                  pin.resolved
                                    ? 'Reabrir comentário'
                                    : 'Marcar como resolvido'
                                }
                              >
                                {pin.resolved ? (
                                  <CheckCircle2 className="h-4 w-4" />
                                ) : (
                                  <Circle className="h-4 w-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteComment(pin.id);
                                }}
                                className="p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                title="Excluir pin"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {isSel ? (
                            <div
                              className="space-y-2 pt-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="grid grid-cols-2 gap-1.5">
                                <input
                                  value={pin.author}
                                  onChange={(e) =>
                                    updateComment(pin.id, {
                                      author: e.target.value,
                                    })
                                  }
                                  placeholder="Autor"
                                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                                />
                                <select
                                  value={pin.category}
                                  onChange={(e) =>
                                    updateComment(pin.id, {
                                      category: e.target.value as CommentCategory,
                                    })
                                  }
                                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                                >
                                  {(
                                    Object.keys(
                                      COMMENT_CATEGORY_CONFIG
                                    ) as CommentCategory[]
                                  ).map((catKey) => (
                                    <option key={catKey} value={catKey}>
                                      {COMMENT_CATEGORY_CONFIG[catKey].label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <textarea
                                autoFocus={!pin.text}
                                rows={3}
                                value={pin.text}
                                onChange={(e) =>
                                  updateComment(pin.id, { text: e.target.value })
                                }
                                placeholder="Descreva o ajuste solicitado, dúvida ou regra de negócio..."
                                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white outline-none focus:border-amber-400 resize-none"
                              />
                            </div>
                          ) : (
                            <div className="text-xs text-slate-300">
                              <span className="font-semibold text-slate-200">
                                {pin.author || 'Revisor'}:
                              </span>{' '}
                              {pin.text || (
                                <span className="italic text-slate-500">
                                  Clique para escrever o comentário...
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {selectedComment && (
                  <p className="text-[11px] text-slate-500">
                    Dica: clique em outros pontos do print para adicionar mais pins.
                  </p>
                )}
              </>
            )}

            {/* DETAILS & HOMOLOGATION TAB */}
            {activeTab === 'details' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-2">
                    Status de homologação da tela
                  </label>
                  <StatusSelector
                    value={screen.status}
                    onChange={(status) => onUpdateScreen({ ...screen, status })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Notas de apresentação / Critérios de aceite
                  </label>
                  <textarea
                    rows={5}
                    value={screen.description}
                    onChange={(e) =>
                      onUpdateScreen({ ...screen, description: e.target.value })
                    }
                    placeholder="Explique o objetivo desta tela, regras de negócio que precisam ser validadas na reunião ou observações técnicas..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500 leading-relaxed"
                  />
                </div>

                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <button
                    type="button"
                    disabled={screen.isStart}
                    onClick={() => onSetStartScreen(screen.id)}
                    className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 hover:bg-slate-800 disabled:opacity-50 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5 text-indigo-400" />
                    {screen.isStart
                      ? 'Esta já é a Tela Inicial do fluxo'
                      : 'Definir como Tela Inicial'}
                  </button>

                  <input
                    ref={replaceImgRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        handleReplaceImage(f);
                        e.target.value = '';
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => replaceImgRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-slate-400" />
                    Substituir print (mantém hotspots e pins)
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Persistent Quick Status Footer inside Sidebar */}
          {activeTab !== 'details' && (
            <div className="p-3.5 border-t border-slate-800 bg-slate-950/70 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Homologação rápida
                </span>
              </div>
              <StatusSelector
                size="sm"
                value={screen.status}
                onChange={(status) => onUpdateScreen({ ...screen, status })}
              />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};

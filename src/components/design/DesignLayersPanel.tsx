import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Frame,
  Square,
  Circle,
  Minus,
  ArrowRight,
  Triangle,
  Star,
  Type,
  Image as ImageIcon,
  Folder,
  Plus,
  Layers,
  Columns3,
  Rows3,
  PenTool,
  Component,
  Diamond,
  Palette,
  Trash2,
  Sparkles,
} from 'lucide-react';
import {
  DesignDocument,
  DesignNode,
  DesignToken,
  DesignTokenType,
  FRAME_PRESETS,
  FramePreset,
} from '../../types/design';
import { getMainComponents } from '../../utils/componentEngine';
import { generateId } from '../../utils/imageHelpers';

interface DesignLayersPanelProps {
  doc: DesignDocument;
  selectedIds: Set<string>;
  onSelect: (id: string, additive: boolean) => void;
  onRename: (id: string, name: string) => void;
  onToggleVisible: (id: string) => void;
  onToggleLock: (id: string) => void;
  onCreateFramePreset: (preset: FramePreset) => void;
  onFocusNode: (id: string) => void;
  onInsertComponentInstance: (componentId: string) => void;
  onUpdateTokens: (tokens: DesignToken[]) => void;
  onSeedStarterTokens: () => void;
}

function getNodeIcon(node: DesignNode) {
  const cls = 'h-3.5 w-3.5 shrink-0';
  if (node.isComponent) {
    return <Component className={`${cls} text-purple-400`} />;
  }
  if (node.componentId) {
    return <Diamond className={`${cls} text-purple-400`} />;
  }
  if (node.type === 'frame' && node.autoLayout?.enabled) {
    return node.autoLayout.direction === 'horizontal' ? (
      <Columns3 className={`${cls} text-sky-400`} />
    ) : (
      <Rows3 className={`${cls} text-sky-400`} />
    );
  }
  switch (node.type) {
    case 'frame':
      return <Frame className={`${cls} text-indigo-400`} />;
    case 'rectangle':
      return <Square className={`${cls} text-slate-400`} />;
    case 'ellipse':
      return <Circle className={`${cls} text-violet-400`} />;
    case 'line':
      return <Minus className={`${cls} text-slate-400 -rotate-45`} />;
    case 'arrow':
      return <ArrowRight className={`${cls} text-sky-400 -rotate-45`} />;
    case 'polygon':
      return <Triangle className={`${cls} text-emerald-400`} />;
    case 'star':
      return <Star className={`${cls} text-amber-400`} />;
    case 'vector':
      return <PenTool className={`${cls} text-fuchsia-400`} />;
    case 'text':
      return <Type className={`${cls} text-pink-400`} />;
    case 'image':
      return <ImageIcon className={`${cls} text-cyan-400`} />;
    case 'group':
      return <Folder className={`${cls} text-amber-300`} />;
  }
}

export const DesignLayersPanel: React.FC<DesignLayersPanelProps> = ({
  doc,
  selectedIds,
  onSelect,
  onRename,
  onToggleVisible,
  onToggleLock,
  onCreateFramePreset,
  onFocusNode,
  onInsertComponentInstance,
  onUpdateTokens,
  onSeedStarterTokens,
}) => {
  const [activeTab, setActiveTab] = useState<'layers' | 'assets' | 'tokens'>('layers');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [showPresets, setShowPresets] = useState(false);

  const mainComponents = getMainComponents(doc);
  const tokens = doc.tokens ?? [];

  const handleAddToken = (type: DesignTokenType) => {
    const count = tokens.filter((t) => t.type === type).length + 1;
    const newToken: DesignToken = {
      id: generateId('tok'),
      name: type === 'color' ? `color/custom-${count}` : `size/custom-${count}`,
      type,
      value: type === 'color' ? '#6366f1' : 12,
    };
    onUpdateTokens([...tokens, newToken]);
  };

  const handlePatchToken = (id: string, patch: Partial<DesignToken>) => {
    onUpdateTokens(tokens.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const handleDeleteToken = (id: string) => {
    onUpdateTokens(tokens.filter((t) => t.id !== id));
  };

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderTree = (ids: string[], depth: number): React.ReactNode => {
    // Render top-most layer first (reverse of paint z-order, matching Figma)
    return [...ids].reverse().map((id) => {
      const node: DesignNode | undefined = doc.nodes[id];
      if (!node) return null;
      const children = doc.childrenById[id] ?? [];
      const hasChildren = children.length > 0;
      const isCollapsed = collapsed.has(id);
      const isSelected = selectedIds.has(id);
      const isTopFrame = node.type === 'frame' && node.parentId === null;

      return (
        <div key={id}>
          <div
            onClick={(e) => onSelect(id, e.shiftKey || e.metaKey || e.ctrlKey)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              setEditingId(id);
              setDraftName(node.name);
            }}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            className={`group flex items-center gap-1.5 pr-2 py-1.5 text-xs select-none cursor-pointer border-l-2 transition-colors ${
              isSelected
                ? 'bg-indigo-600/20 text-white border-indigo-400'
                : 'text-slate-300 hover:bg-slate-800/70 border-transparent'
            } ${!node.visible ? 'opacity-45' : ''}`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (hasChildren) toggleCollapse(id);
              }}
              className={`h-4 w-4 flex items-center justify-center rounded hover:bg-slate-700/60 shrink-0 ${
                hasChildren ? 'opacity-100 cursor-pointer' : 'opacity-0 pointer-events-none'
              }`}
            >
              {isCollapsed ? (
                <ChevronRight className="h-3 w-3 text-slate-400" />
              ) : (
                <ChevronDown className="h-3 w-3 text-slate-400" />
              )}
            </button>

            {getNodeIcon(node)}

            {editingId === id ? (
              <input
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={() => {
                  const trimmed = draftName.trim();
                  if (trimmed && trimmed !== node.name) {
                    onRename(id, trimmed);
                  }
                  setEditingId(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const trimmed = draftName.trim();
                    if (trimmed && trimmed !== node.name) {
                      onRename(id, trimmed);
                    }
                    setEditingId(null);
                  } else if (e.key === 'Escape') {
                    setEditingId(null);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                className="flex-1 min-w-0 bg-slate-950 border border-indigo-500 rounded px-1 py-0.5 text-xs text-white outline-none"
              />
            ) : (
              <span
                className={`flex-1 min-w-0 truncate ${
                  isTopFrame ? 'font-semibold text-slate-100' : ''
                }`}
                title={`${node.name} (duplo clique para renomear)`}
              >
                {node.name}
              </span>
            )}

            {isTopFrame && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onFocusNode(id);
                }}
                title="Frame sincronizado como tela no Fluxo (clique para centralizar)"
                className="h-2 w-2 rounded-full bg-emerald-400 shrink-0 opacity-80 hover:opacity-100 cursor-pointer"
              />
            )}

            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLock(id);
                }}
                title={node.locked ? 'Desbloquear' : 'Bloquear'}
                className={`p-0.5 rounded hover:bg-slate-700 cursor-pointer ${
                  node.locked ? 'opacity-100 text-amber-400' : 'text-slate-400'
                }`}
              >
                {node.locked ? (
                  <Lock className="h-3 w-3" />
                ) : (
                  <Unlock className="h-3 w-3" />
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleVisible(id);
                }}
                title={node.visible ? 'Ocultar' : 'Mostrar'}
                className="p-0.5 rounded hover:bg-slate-700 text-slate-400 cursor-pointer"
              >
                {node.visible ? (
                  <Eye className="h-3 w-3" />
                ) : (
                  <EyeOff className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>

          {hasChildren && !isCollapsed && renderTree(children, depth + 1)}
        </div>
      );
    });
  };

  return (
    <aside className="w-60 shrink-0 border-r border-slate-800/90 bg-slate-950/95 flex flex-col select-none z-20">
      {/* Top Tabs: Camadas | Ativos | Tokens */}
      <div className="h-10 px-1.5 border-b border-slate-800/80 flex items-center gap-0.5">
        {(
          [
            ['layers', 'Camadas', <Layers className="h-3 w-3" key="l" />],
            ['assets', 'Ativos', <Component className="h-3 w-3" key="a" />],
            ['tokens', 'Tokens', <Palette className="h-3 w-3" key="t" />],
          ] as const
        ).map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`flex-1 flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              activeTab === id
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {icon}
            <span>{label}</span>
          </button>
        ))}
      </div>

      {activeTab === 'layers' && (
        <>
          <div className="px-3 py-1.5 border-b border-slate-800/60 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Árvore da Cena
            </span>
            <button
              type="button"
              onClick={() => setShowPresets((v) => !v)}
              className="flex items-center gap-1 rounded-md bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/35 px-2 py-0.5 text-[10px] font-semibold text-indigo-300 transition-colors cursor-pointer"
              title="Adicionar novo Frame (Tela)"
            >
              <Plus className="h-3 w-3" />
              <span>Frame</span>
            </button>
          </div>

          {showPresets && (
            <div className="p-2 border-b border-slate-800 bg-slate-900/80 space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                Presets de Frame (Tela)
              </p>
              <div className="grid grid-cols-2 gap-1">
                {FRAME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onCreateFramePreset(preset);
                      setShowPresets(false);
                    }}
                    className="flex flex-col items-start rounded-lg border border-slate-800 bg-slate-950/80 hover:border-indigo-500/60 hover:bg-indigo-500/10 px-2 py-1.5 text-left transition-colors cursor-pointer"
                  >
                    <span className="text-[11px] font-semibold text-slate-200">
                      {preset.name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {preset.width}×{preset.height}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto py-1">
            {doc.rootIds.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs text-slate-500">Nenhuma camada ainda.</p>
                <p className="text-[11px] text-slate-600 mt-1">
                  Pressione <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">F</kbd> para criar um Frame ou <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">R</kbd> para formas.
                </p>
              </div>
            ) : (
              renderTree(doc.rootIds, 0)
            )}
          </div>
        </>
      )}

      {activeTab === 'assets' && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 px-0.5">
            Componentes ({mainComponents.length})
          </p>
          {mainComponents.length === 0 ? (
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4 text-center space-y-1.5">
              <Component className="h-5 w-5 text-purple-400 mx-auto opacity-80" />
              <p className="text-xs font-semibold text-slate-300">
                Nenhum componente ainda
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Selecione um Frame ou elementos e pressione{' '}
                <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                  Ctrl+Alt+K
                </kbd>{' '}
                para criar um Componente reutilizável.
              </p>
            </div>
          ) : (
            mainComponents.map((comp) => (
              <div
                key={comp.id}
                className="rounded-xl border border-purple-500/25 bg-purple-500/5 p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => onFocusNode(comp.id)}
                    className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer group"
                    title="Ir para o Componente Principal"
                  >
                    <Component className="h-3.5 w-3.5 text-purple-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-200 truncate group-hover:text-purple-300">
                        {comp.name}
                      </p>
                      {comp.variantName && (
                        <p className="text-[10px] text-purple-300/75 truncate">
                          {comp.variantName} · {Math.round(comp.width)}×{Math.round(comp.height)}
                        </p>
                      )}
                    </div>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onInsertComponentInstance(comp.id)}
                  className="w-full flex items-center justify-center gap-1 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/40 py-1 text-[11px] font-semibold text-purple-200 transition-colors cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Inserir Instância</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'tokens' && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Design Tokens ({tokens.length})
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleAddToken('color')}
                title="Novo Token de Cor"
                className="rounded-md border border-slate-800 bg-slate-900 hover:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-pink-300 cursor-pointer"
              >
                + Cor
              </button>
              <button
                type="button"
                onClick={() => handleAddToken('number')}
                title="Novo Token Numérico"
                className="rounded-md border border-slate-800 bg-slate-900 hover:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 cursor-pointer"
              >
                + Núm
              </button>
            </div>
          </div>

          {tokens.length === 0 ? (
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4 text-center space-y-2.5">
              <Palette className="h-5 w-5 text-indigo-400 mx-auto opacity-80" />
              <p className="text-xs font-semibold text-slate-300">
                Variáveis e Estilos
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Crie tokens de cor e medida e vincule aos seus elementos para atualizar todo o design de uma vez.
              </p>
              <button
                type="button"
                onClick={onSeedStarterTokens}
                className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/40 py-1.5 text-[11px] font-semibold text-indigo-200 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Criar Tokens Iniciais</span>
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              {tokens.map((token) => (
                <div
                  key={token.id}
                  className="group flex items-center gap-1.5 rounded-lg border border-slate-800/90 bg-slate-900/60 px-2 py-1.5"
                >
                  {token.type === 'color' ? (
                    <input
                      type="color"
                      value={typeof token.value === 'string' ? token.value : '#6366f1'}
                      onChange={(e) =>
                        handlePatchToken(token.id, { value: e.target.value })
                      }
                      className="h-5 w-5 rounded border border-slate-700 bg-transparent cursor-pointer shrink-0"
                    />
                  ) : (
                    <span className="h-5 w-5 rounded bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-[10px] font-mono font-bold text-sky-300 shrink-0">
                      #
                    </span>
                  )}

                  <input
                    type="text"
                    value={token.name}
                    onChange={(e) =>
                      handlePatchToken(token.id, { name: e.target.value })
                    }
                    className="flex-1 min-w-0 bg-transparent text-[11px] font-medium text-slate-200 outline-none focus:text-white"
                  />

                  {token.type === 'number' && (
                    <input
                      type="number"
                      value={typeof token.value === 'number' ? token.value : 0}
                      onChange={(e) => {
                        const n = parseFloat(e.target.value);
                        if (Number.isFinite(n)) {
                          handlePatchToken(token.id, { value: n });
                        }
                      }}
                      className="w-11 rounded bg-slate-950 border border-slate-800 px-1 py-0.5 text-[10px] font-mono text-sky-300 text-right outline-none"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeleteToken(token.id)}
                    title="Remover token"
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </aside>
  );
};

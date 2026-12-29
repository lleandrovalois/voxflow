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
} from 'lucide-react';
import {
  DesignDocument,
  DesignNode,
  FRAME_PRESETS,
  FramePreset,
} from '../../types/design';

interface DesignLayersPanelProps {
  doc: DesignDocument;
  selectedIds: Set<string>;
  onSelect: (id: string, additive: boolean) => void;
  onRename: (id: string, name: string) => void;
  onToggleVisible: (id: string) => void;
  onToggleLock: (id: string) => void;
  onCreateFramePreset: (preset: FramePreset) => void;
  onFocusNode: (id: string) => void;
}

function getNodeIcon(node: DesignNode) {
  const cls = 'h-3.5 w-3.5 shrink-0';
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
}) => {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [showPresets, setShowPresets] = useState(false);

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
      <div className="h-10 px-3 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
          <Layers className="h-3.5 w-3.5 text-indigo-400" />
          <span>Camadas</span>
        </div>
        <button
          type="button"
          onClick={() => setShowPresets((v) => !v)}
          className="flex items-center gap-1 rounded-md bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/35 px-2 py-0.5 text-[11px] font-semibold text-indigo-300 transition-colors cursor-pointer"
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
    </aside>
  );
};

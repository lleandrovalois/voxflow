import React, { useState } from 'react';
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  ArrowUpToLine,
  ArrowDownToLine,
  Copy,
  Trash2,
  Group,
  Ungroup,
  ExternalLink,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  ArrowDown,
  WrapText,
  Plus,
  Minus,
  Pin,
  Combine,
  PenTool,
  Component,
  Diamond,
  Unlink,
  RotateCcw,
  Download,
  Code2,
} from 'lucide-react';
import {
  AutoLayoutAlign,
  AutoLayoutConfig,
  AutoLayoutCrossAlign,
  BooleanOperation,
  ConstraintsConfig,
  DEFAULT_SWATCHES,
  DesignDocument,
  DesignNode,
  FRAME_PRESETS,
  FramePreset,
  HorizontalConstraint,
  SizingMode,
  VerticalConstraint,
} from '../../types/design';
import {
  isAutoLayoutFrame,
  isControlledByAutoLayout,
} from '../../utils/autoLayoutEngine';
import { canApplyBoolean } from '../../utils/vectorEngine';
import { getVariantsForComponent } from '../../utils/componentEngine';
import type { ExportFormat, ExportScale } from '../../utils/designExporter';

interface DesignInspectorPanelProps {
  doc: DesignDocument;
  selectedIds: Set<string>;
  onUpdateNodes: (patches: Record<string, Partial<DesignNode>>) => void;
  onUpdateCanvasBg: (color: string) => void;
  onAlign: (align: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom') => void;
  onDistribute: (axis: 'horizontal' | 'vertical') => void;
  onReorderZ: (direction: 'front' | 'back' | 'forward' | 'backward') => void;
  onGroup: () => void;
  onUngroup: () => void;
  onToggleAutoLayout: () => void;
  onResizeNodeWithConstraints: (nodeId: string, width: number, height: number) => void;
  onApplyBoolean: (op: BooleanOperation) => void;
  onEnterVectorEdit: (nodeId: string) => void;
  onCreateComponent: () => void;
  onAddVariant: (componentId: string) => void;
  onInsertInstance: (componentId: string) => void;
  onSwapVariant: (instanceId: string, targetComponentId: string) => void;
  onDetachInstance: (instanceId: string) => void;
  onResetInstance: (instanceId: string) => void;
  onFocusNode: (nodeId: string) => void;
  onExportSelection: (format: ExportFormat, scale: ExportScale) => void;
  onCopyAsSvg: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onCreateFramePreset: (preset: FramePreset) => void;
  onOpenInFlow?: (frameId: string) => void;
}

const NumberField: React.FC<{
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step = 1, onChange }) => (
  <label className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 focus-within:border-indigo-500">
    <span className="text-[10px] font-bold text-slate-500 w-3.5 shrink-0">
      {label}
    </span>
    <input
      type="number"
      value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        const parsed = parseFloat(e.target.value);
        if (Number.isFinite(parsed)) onChange(parsed);
      }}
      className="w-full min-w-0 bg-transparent text-xs font-mono text-slate-100 outline-none"
    />
  </label>
);

export const DesignInspectorPanel: React.FC<DesignInspectorPanelProps> = ({
  doc,
  selectedIds,
  onUpdateNodes,
  onUpdateCanvasBg,
  onAlign,
  onDistribute,
  onReorderZ,
  onGroup,
  onUngroup,
  onToggleAutoLayout,
  onResizeNodeWithConstraints,
  onApplyBoolean,
  onEnterVectorEdit,
  onCreateComponent,
  onAddVariant,
  onInsertInstance,
  onSwapVariant,
  onDetachInstance,
  onResetInstance,
  onFocusNode,
  onExportSelection,
  onCopyAsSvg,
  onDuplicate,
  onDelete,
  onCreateFramePreset,
  onOpenInFlow,
}) => {
  const selectedNodes = Array.from(selectedIds)
    .map((id) => doc.nodes[id])
    .filter((n): n is DesignNode => Boolean(n));

  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [exportScale, setExportScale] = useState<ExportScale>(2);

  const single = selectedNodes.length === 1 ? selectedNodes[0] : null;
  const multi = selectedNodes.length > 1;

  const patchSelected = (patch: Partial<DesignNode>) => {
    const patches: Record<string, Partial<DesignNode>> = {};
    for (const n of selectedNodes) {
      patches[n.id] = patch;
    }
    onUpdateNodes(patches);
  };

  if (selectedNodes.length === 0) {
    return (
      <aside className="w-64 shrink-0 border-l border-slate-800/90 bg-slate-950/95 flex flex-col overflow-y-auto z-20 select-none">
        <div className="h-10 px-3 border-b border-slate-800/80 flex items-center text-xs font-bold text-slate-200">
          Canvas
        </div>

        <div className="p-3 space-y-4">
          <div>
            <p className="text-[11px] font-semibold text-slate-400 mb-2">
              Cor de Fundo do Canvas
            </p>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={doc.backgroundColor}
                onChange={(e) => onUpdateCanvasBg(e.target.value)}
                className="h-7 w-7 rounded border border-slate-700 bg-transparent cursor-pointer"
              />
              <input
                type="text"
                value={doc.backgroundColor}
                onChange={(e) => onUpdateCanvasBg(e.target.value)}
                className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-200 outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="border-t border-slate-800/80 pt-3">
            <p className="text-[11px] font-semibold text-slate-400 mb-2">
              Criar Frame Rápido
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {FRAME_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onCreateFramePreset(preset)}
                  className="flex flex-col items-start rounded-lg border border-slate-800 bg-slate-900/70 hover:border-indigo-500/60 hover:bg-indigo-500/10 px-2.5 py-2 text-left transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-slate-200">
                    {preset.name}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    {preset.width} × {preset.height}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-800/80 pt-3 space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-400 mb-1">
              Atalhos Rápidos
            </p>
            {[
              ['V / H', 'Selecionar / Mover canvas'],
              ['F / R / O', 'Frame / Retângulo / Elipse'],
              ['L / Shift+L', 'Linha / Seta'],
              ['P', 'Pen Tool (Caneta Bézier)'],
              ['T / I', 'Texto / Imagem'],
              ['Ctrl+D', 'Duplicar seleção'],
              ['Ctrl+G', 'Agrupar / Desagrupar'],
              ['Shift+A', 'Auto Layout (ativar/agrupar)'],
              ['Ctrl+Alt+K', 'Criar Componente'],
              ['Ctrl+Z / Y', 'Desfazer / Refazer'],
              ['Shift+1', 'Enquadrar tudo'],
            ].map(([k, desc]) => (
              <div
                key={k}
                className="flex items-center justify-between text-[11px]"
              >
                <span className="text-slate-500">{desc}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] font-mono text-slate-300">
                  {k}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      </aside>
    );
  }

  const primary = selectedNodes[0];
  const isTopFrame = single?.type === 'frame' && single.parentId === null;
  const canGroup = multi;
  const canUngroup = single?.type === 'group';
  const parentNode = single?.parentId ? doc.nodes[single.parentId] : null;
  const parentHasAL = isAutoLayoutFrame(parentNode);
  const controlledByAL = single ? isControlledByAutoLayout(doc, single.id) : false;
  const showConstraints = Boolean(single && parentNode?.type === 'frame' && !controlledByAL);
  const showBooleans = canApplyBoolean(doc, selectedIds);
  const colorTokens = (doc.tokens ?? []).filter((t) => t.type === 'color');
  const numberTokens = (doc.tokens ?? []).filter((t) => t.type === 'number');
  const instanceVariants = single?.componentId
    ? getVariantsForComponent(doc, single.componentId)
    : [];

  const updateAutoLayout = (patch: Partial<AutoLayoutConfig>) => {
    if (!single || !single.autoLayout) return;
    patchSelected({
      autoLayout: { ...single.autoLayout, ...patch },
    });
  };

  const updateConstraints = (patch: Partial<ConstraintsConfig>) => {
    if (!single) return;
    const current: ConstraintsConfig = single.constraints ?? {
      horizontal: 'left',
      vertical: 'top',
    };
    patchSelected({ constraints: { ...current, ...patch } });
  };

  return (
    <aside className="w-64 shrink-0 border-l border-slate-800/90 bg-slate-950/95 flex flex-col overflow-y-auto z-20 select-none">
      {/* Header */}
      <div className="h-10 px-3 border-b border-slate-800/80 flex items-center justify-between">
        <span className="text-xs font-bold text-slate-200 truncate">
          {single ? single.name : `${selectedNodes.length} selecionados`}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onDuplicate}
            title="Duplicar (Ctrl+D)"
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Excluir (Delete)"
            className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Synced Frame Banner */}
      {isTopFrame && single && (
        <div className="mx-3 mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>Sincronizado no Fluxo</span>
          </div>
          <p className="text-[10px] text-emerald-200/75 leading-relaxed">
            Este Frame aparece automaticamente como tela no Fluxo, Apresentação e PDF.
          </p>
          {onOpenInFlow && (
            <button
              type="button"
              onClick={() => onOpenInFlow(single.id)}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 py-1 text-[11px] font-semibold text-emerald-200 transition-colors cursor-pointer"
            >
              <ExternalLink className="h-3 w-3" />
              <span>Abrir no Modo Fluxo</span>
            </button>
          )}
        </div>
      )}

      <div className="p-3 space-y-4">
        {/* Alignment bar */}
        <div>
          <div className="flex items-center justify-between gap-0.5 rounded-lg border border-slate-800 bg-slate-900/70 p-1">
            <button
              type="button"
              onClick={() => onAlign('left')}
              title="Alinhar à esquerda"
              className="p-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <AlignStartVertical className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onAlign('centerH')}
              title="Centralizar horizontalmente"
              className="p-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <AlignCenterVertical className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onAlign('right')}
              title="Alinhar à direita"
              className="p-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <AlignEndVertical className="h-3.5 w-3.5" />
            </button>
            <div className="h-4 w-px bg-slate-800" />
            <button
              type="button"
              onClick={() => onAlign('top')}
              title="Alinhar ao topo"
              className="p-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <AlignStartHorizontal className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onAlign('centerV')}
              title="Centralizar verticalmente"
              className="p-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <AlignCenterHorizontal className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onAlign('bottom')}
              title="Alinhar embaixo"
              className="p-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <AlignEndHorizontal className="h-3.5 w-3.5" />
            </button>
          </div>
          {selectedNodes.length >= 3 && (
            <div className="grid grid-cols-2 gap-1.5 mt-1.5">
              <button
                type="button"
                onClick={() => onDistribute('horizontal')}
                className="rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 py-1 text-[10px] font-semibold text-slate-300 cursor-pointer"
              >
                Distribuir H
              </button>
              <button
                type="button"
                onClick={() => onDistribute('vertical')}
                className="rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 py-1 text-[10px] font-semibold text-slate-300 cursor-pointer"
              >
                Distribuir V
              </button>
            </div>
          )}
        </div>

        {/* Component / Variant / Instance Section */}
        <div className="space-y-2 border-t border-slate-800/80 pt-3">
          {single?.isComponent ? (
            <div className="rounded-xl border border-purple-500/35 bg-purple-500/10 p-2.5 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-purple-300">
                <Component className="h-3.5 w-3.5" />
                <span>Componente Principal</span>
              </div>
              <label className="block space-y-1">
                <span className="text-[10px] text-purple-200/70">Variante</span>
                <input
                  type="text"
                  value={single.variantName ?? 'Default'}
                  onChange={(e) => patchSelected({ variantName: e.target.value })}
                  className="w-full rounded-lg border border-purple-500/30 bg-slate-950/80 px-2 py-1 text-xs text-white outline-none focus:border-purple-400"
                />
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onAddVariant(single.id)}
                  className="rounded-lg border border-purple-500/40 bg-purple-600/20 hover:bg-purple-600/35 py-1 text-[10px] font-semibold text-purple-200 cursor-pointer"
                >
                  + Variante
                </button>
                <button
                  type="button"
                  onClick={() => onInsertInstance(single.id)}
                  className="rounded-lg border border-purple-500/40 bg-purple-600/20 hover:bg-purple-600/35 py-1 text-[10px] font-semibold text-purple-200 cursor-pointer"
                >
                  + Instância
                </button>
              </div>
            </div>
          ) : single?.componentId ? (
            <div className="rounded-xl border border-purple-500/35 bg-purple-500/10 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-purple-300">
                  <Diamond className="h-3.5 w-3.5" />
                  <span>Instância</span>
                </span>
                <button
                  type="button"
                  onClick={() => onFocusNode(single.componentId!)}
                  className="text-[10px] font-semibold text-purple-300 hover:underline cursor-pointer"
                >
                  Ir ao Principal
                </button>
              </div>

              {instanceVariants.length > 1 && (
                <label className="block space-y-1">
                  <span className="text-[10px] text-purple-200/70">Variante</span>
                  <select
                    value={single.componentId}
                    onChange={(e) => onSwapVariant(single.id, e.target.value)}
                    className="w-full rounded-lg border border-purple-500/35 bg-slate-950/90 px-2 py-1 text-xs text-white outline-none"
                  >
                    {instanceVariants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.variantName || v.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onResetInstance(single.id)}
                  title="Redefinir overrides"
                  className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 py-1 text-[10px] font-semibold text-slate-300 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Redefinir</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDetachInstance(single.id)}
                  title="Desvincular do Componente Principal"
                  className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 py-1 text-[10px] font-semibold text-slate-300 cursor-pointer"
                >
                  <Unlink className="h-3 w-3" />
                  <span>Desvincular</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onCreateComponent}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-purple-500/35 bg-purple-500/10 hover:bg-purple-500/20 py-1.5 text-[11px] font-semibold text-purple-200 transition-colors cursor-pointer"
            >
              <Component className="h-3.5 w-3.5 text-purple-400" />
              <span>Criar Componente (Ctrl+Alt+K)</span>
            </button>
          )}
        </div>

        {/* Boolean Operations (when 2+ shapes selected) */}
        {showBooleans && (
          <div className="space-y-2 border-t border-slate-800/80 pt-3">
            <div className="flex items-center gap-1.5">
              <Combine className="h-3.5 w-3.5 text-fuchsia-400" />
              <p className="text-[11px] font-semibold text-slate-300">
                Operações Booleanas
              </p>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['union', 'Unir'],
                  ['subtract', 'Subtrair'],
                  ['intersect', 'Interseção'],
                  ['exclude', 'Excluir'],
                ] as [BooleanOperation, string][]
              ).map(([op, label]) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => onApplyBoolean(op)}
                  className="rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 hover:bg-fuchsia-500/25 py-1.5 text-[11px] font-semibold text-fuchsia-200 transition-colors cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Vector Path Controls */}
        {single?.type === 'vector' && single.vector && (
          <div className="space-y-2 border-t border-slate-800/80 pt-3">
            <div className="flex items-center gap-1.5">
              <PenTool className="h-3.5 w-3.5 text-fuchsia-400" />
              <p className="text-[11px] font-semibold text-slate-300">Vetor</p>
            </div>
            {single.vector.points.length > 0 && !single.vector.svgPath && (
              <>
                <button
                  type="button"
                  onClick={() => onEnterVectorEdit(single.id)}
                  className="w-full rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 py-1.5 text-xs font-semibold text-fuchsia-200 transition-colors cursor-pointer"
                >
                  Editar Pontos / Curvas
                </button>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[11px] text-slate-300">
                    Caminho fechado
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(single.vector.closed)}
                    onChange={(e) =>
                      patchSelected({
                        vector: { ...single.vector!, closed: e.target.checked },
                        fill:
                          e.target.checked && single.fill === 'transparent'
                            ? '#6366f1'
                            : single.fill,
                      })
                    }
                    className="accent-fuchsia-500 cursor-pointer"
                  />
                </label>
              </>
            )}
          </div>
        )}

        {/* Position & Size */}
        {single && (
          <div className="space-y-2 border-t border-slate-800/80 pt-3">
            <p className="text-[11px] font-semibold text-slate-400">
              Posição e Tamanho
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                label="X"
                value={single.x}
                onChange={(x) => patchSelected({ x })}
              />
              <NumberField
                label="Y"
                value={single.y}
                onChange={(y) => patchSelected({ y })}
              />
              <NumberField
                label="W"
                value={single.width}
                min={1}
                onChange={(width) => {
                  const nextW = Math.max(1, width);
                  if (single.type === 'frame') {
                    onResizeNodeWithConstraints(single.id, nextW, single.height);
                  } else {
                    patchSelected({
                      width: nextW,
                      layoutSizingHorizontal: 'fixed',
                    });
                  }
                }}
              />
              <NumberField
                label="H"
                value={single.height}
                min={1}
                onChange={(height) => {
                  const nextH = Math.max(1, height);
                  if (single.type === 'frame') {
                    onResizeNodeWithConstraints(single.id, single.width, nextH);
                  } else {
                    patchSelected({
                      height: nextH,
                      layoutSizingVertical: 'fixed',
                    });
                  }
                }}
              />
              <NumberField
                label="°"
                value={single.rotation}
                onChange={(rotation) => patchSelected({ rotation })}
              />
              {(single.type === 'frame' ||
                single.type === 'rectangle' ||
                single.type === 'image') && (
                <NumberField
                  label="R"
                  value={single.cornerRadius}
                  min={0}
                  onChange={(cornerRadius) =>
                    patchSelected({
                      cornerRadius: Math.max(0, cornerRadius),
                      tokenBindings: {
                        ...single.tokenBindings,
                        cornerRadius: undefined,
                      },
                    })
                  }
                />
              )}
            </div>

            {numberTokens.length > 0 &&
              (single.type === 'frame' ||
                single.type === 'rectangle' ||
                single.type === 'image') && (
                <select
                  value={single.tokenBindings?.cornerRadius ?? ''}
                  onChange={(e) => {
                    const tokId = e.target.value || undefined;
                    const tok = numberTokens.find((t) => t.id === tokId);
                    patchSelected({
                      ...(tok && typeof tok.value === 'number'
                        ? { cornerRadius: Math.max(0, tok.value) }
                        : {}),
                      tokenBindings: {
                        ...single.tokenBindings,
                        cornerRadius: tokId,
                      },
                    });
                  }}
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[10px] text-sky-300 outline-none"
                >
                  <option value="">Token de Raio (nenhum)</option>
                  {numberTokens.map((t) => (
                    <option key={t.id} value={t.id}>
                      Token: {t.name} ({t.value}px)
                    </option>
                  ))}
                </select>
              )}

            {single.type === 'frame' && (
              <label className="flex items-center justify-between pt-1 cursor-pointer">
                <span className="text-[11px] text-slate-300">
                  Recortar conteúdo (Clip)
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(single.clipContent)}
                  onChange={(e) =>
                    patchSelected({ clipContent: e.target.checked })
                  }
                  className="accent-indigo-500 cursor-pointer"
                />
              </label>
            )}
          </div>
        )}

        {/* Auto Layout Section */}
        <div className="space-y-2.5 border-t border-slate-800/80 pt-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold text-slate-400">
              Auto Layout
            </p>
            <button
              type="button"
              onClick={onToggleAutoLayout}
              title="Ativar/Desativar Auto Layout (Shift+A)"
              className="flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 hover:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-sky-400 cursor-pointer"
            >
              {single?.autoLayout?.enabled ? (
                <>
                  <Minus className="h-3 w-3" />
                  <span>Remover</span>
                </>
              ) : (
                <>
                  <Plus className="h-3 w-3" />
                  <span>Shift+A</span>
                </>
              )}
            </button>
          </div>

          {single?.type === 'frame' && single.autoLayout?.enabled && (
            <div className="space-y-2.5">
              {/* Direction + Wrap */}
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() =>
                    updateAutoLayout({ direction: 'horizontal', wrap: false })
                  }
                  title="Horizontal"
                  className={`flex items-center justify-center py-1.5 rounded-lg border text-xs cursor-pointer ${
                    single.autoLayout.direction === 'horizontal' &&
                    !single.autoLayout.wrap
                      ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateAutoLayout({ direction: 'vertical', wrap: false })
                  }
                  title="Vertical"
                  className={`flex items-center justify-center py-1.5 rounded-lg border text-xs cursor-pointer ${
                    single.autoLayout.direction === 'vertical' &&
                    !single.autoLayout.wrap
                      ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateAutoLayout({
                      direction: 'horizontal',
                      wrap: !single.autoLayout?.wrap,
                    })
                  }
                  title="Quebrar linha (Wrap)"
                  className={`flex items-center justify-center py-1.5 rounded-lg border text-xs cursor-pointer ${
                    single.autoLayout.wrap
                      ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  <WrapText className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* 3x3 Figma Alignment Grid + Gap */}
              <div className="flex items-start gap-2">
                <div
                  className="grid grid-cols-3 gap-0.5 rounded-lg border border-slate-800 bg-slate-900 p-1 shrink-0"
                  title="Alinhamento dos itens"
                >
                  {(
                    [
                      ['start', 'start'],
                      ['center', 'start'],
                      ['end', 'start'],
                      ['start', 'center'],
                      ['center', 'center'],
                      ['end', 'center'],
                      ['start', 'end'],
                      ['center', 'end'],
                      ['end', 'end'],
                    ] as [AutoLayoutAlign, AutoLayoutCrossAlign][]
                  ).map(([colAlign, rowAlign], idx) => {
                    const isRow = single.autoLayout!.direction === 'horizontal';
                    const targetPrimary = isRow ? colAlign : (rowAlign as AutoLayoutAlign);
                    const targetCross = isRow ? rowAlign : (colAlign as AutoLayoutCrossAlign);
                    const active =
                      single.autoLayout!.primaryAxisAlign === targetPrimary &&
                      single.autoLayout!.counterAxisAlign === targetCross;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          updateAutoLayout({
                            primaryAxisAlign: targetPrimary,
                            counterAxisAlign: targetCross,
                          })
                        }
                        className={`h-5 w-5 rounded flex items-center justify-center cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-500/30 border border-sky-400'
                            : 'hover:bg-slate-800'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            active ? 'bg-sky-300' : 'bg-slate-600'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <div className="flex-1 space-y-1.5">
                  <NumberField
                    label="G"
                    value={single.autoLayout.gap}
                    min={0}
                    onChange={(gap) => updateAutoLayout({ gap: Math.max(0, gap) })}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateAutoLayout({
                        primaryAxisAlign:
                          single.autoLayout!.primaryAxisAlign === 'space-between'
                            ? 'start'
                            : 'space-between',
                      })
                    }
                    className={`w-full rounded-lg border py-1 text-[10px] font-semibold cursor-pointer ${
                      single.autoLayout.primaryAxisAlign === 'space-between'
                        ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    Space Between
                  </button>
                </div>
              </div>

              {/* Padding (T, R, B, L) */}
              <div className="space-y-1">
                <span className="text-[10px] text-slate-500">Padding (px)</span>
                <div className="grid grid-cols-2 gap-1">
                  <NumberField
                    label="T"
                    value={single.autoLayout.paddingTop}
                    min={0}
                    onChange={(paddingTop) =>
                      updateAutoLayout({ paddingTop: Math.max(0, paddingTop) })
                    }
                  />
                  <NumberField
                    label="B"
                    value={single.autoLayout.paddingBottom}
                    min={0}
                    onChange={(paddingBottom) =>
                      updateAutoLayout({
                        paddingBottom: Math.max(0, paddingBottom),
                      })
                    }
                  />
                  <NumberField
                    label="L"
                    value={single.autoLayout.paddingLeft}
                    min={0}
                    onChange={(paddingLeft) =>
                      updateAutoLayout({ paddingLeft: Math.max(0, paddingLeft) })
                    }
                  />
                  <NumberField
                    label="R"
                    value={single.autoLayout.paddingRight}
                    min={0}
                    onChange={(paddingRight) =>
                      updateAutoLayout({
                        paddingRight: Math.max(0, paddingRight),
                      })
                    }
                  />
                </div>
              </div>

              {/* Frame Sizing: Fixed / Hug / Fill */}
              <div className="grid grid-cols-2 gap-1.5">
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">Largura</span>
                  <select
                    value={single.layoutSizingHorizontal ?? 'fixed'}
                    onChange={(e) =>
                      patchSelected({
                        layoutSizingHorizontal: e.target.value as SizingMode,
                      })
                    }
                    className="w-full rounded-lg border border-slate-800 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200 outline-none focus:border-sky-500"
                  >
                    <option value="fixed">Fixed</option>
                    <option value="hug">Hug</option>
                    {parentHasAL && <option value="fill">Fill</option>}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-500">Altura</span>
                  <select
                    value={single.layoutSizingVertical ?? 'fixed'}
                    onChange={(e) =>
                      patchSelected({
                        layoutSizingVertical: e.target.value as SizingMode,
                      })
                    }
                    className="w-full rounded-lg border border-slate-800 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200 outline-none focus:border-sky-500"
                  >
                    <option value="fixed">Fixed</option>
                    <option value="hug">Hug</option>
                    {parentHasAL && <option value="fill">Fill</option>}
                  </select>
                </label>
              </div>
            </div>
          )}

          {/* Child inside Auto Layout controls */}
          {single && parentHasAL && (
            <div className="space-y-2 rounded-lg border border-slate-800/80 bg-slate-900/50 p-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-sky-300">
                  Filho de Auto Layout
                </span>
                <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(single.layoutAbsolute)}
                    onChange={(e) =>
                      patchSelected({ layoutAbsolute: e.target.checked })
                    }
                    className="accent-sky-500 cursor-pointer"
                  />
                  <span>Absoluto</span>
                </label>
              </div>
              {!single.layoutAbsolute && single.type !== 'frame' && (
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-500">Largura</span>
                    <select
                      value={single.layoutSizingHorizontal ?? 'fixed'}
                      onChange={(e) =>
                        patchSelected({
                          layoutSizingHorizontal: e.target.value as SizingMode,
                        })
                      }
                      className="w-full rounded-lg border border-slate-800 bg-slate-950 px-1.5 py-1 text-[11px] text-slate-200 outline-none"
                    >
                      <option value="fixed">Fixed</option>
                      <option value="fill">Fill</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-500">Altura</span>
                    <select
                      value={single.layoutSizingVertical ?? 'fixed'}
                      onChange={(e) =>
                        patchSelected({
                          layoutSizingVertical: e.target.value as SizingMode,
                        })
                      }
                      className="w-full rounded-lg border border-slate-800 bg-slate-950 px-1.5 py-1 text-[11px] text-slate-200 outline-none"
                    >
                      <option value="fixed">Fixed</option>
                      <option value="fill">Fill</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Constraints Section (for children of a Frame not in AL flow) */}
        {showConstraints && single && (
          <div className="space-y-2 border-t border-slate-800/80 pt-3">
            <div className="flex items-center gap-1.5">
              <Pin className="h-3 w-3 text-indigo-400" />
              <p className="text-[11px] font-semibold text-slate-400">
                Constraints
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              {/* Interactive Figma-style Constraints Pin Box */}
              {(() => {
                const hc = single.constraints?.horizontal ?? 'left';
                const vc = single.constraints?.vertical ?? 'top';
                const pinL = hc === 'left' || hc === 'left-right' || hc === 'scale';
                const pinR = hc === 'right' || hc === 'left-right' || hc === 'scale';
                const pinT = vc === 'top' || vc === 'top-bottom' || vc === 'scale';
                const pinB = vc === 'bottom' || vc === 'top-bottom' || vc === 'scale';
                return (
                  <div className="relative h-14 w-14 shrink-0 rounded-lg border border-slate-700 bg-slate-900 flex items-center justify-center">
                    <div className="h-5 w-5 rounded-sm border border-slate-500 bg-slate-800" />
                    {/* Top pin */}
                    <button
                      type="button"
                      title="Fixar no topo"
                      onClick={() =>
                        updateConstraints({
                          vertical:
                            vc === 'bottom'
                              ? 'top-bottom'
                              : vc === 'top-bottom'
                              ? 'bottom'
                              : 'top',
                        })
                      }
                      className={`absolute top-1 left-1/2 -translate-x-1/2 w-0.5 h-3 rounded cursor-pointer ${
                        pinT ? 'bg-indigo-400' : 'bg-slate-700 hover:bg-slate-500'
                      }`}
                    />
                    {/* Bottom pin */}
                    <button
                      type="button"
                      title="Fixar embaixo"
                      onClick={() =>
                        updateConstraints({
                          vertical:
                            vc === 'top'
                              ? 'top-bottom'
                              : vc === 'top-bottom'
                              ? 'top'
                              : 'bottom',
                        })
                      }
                      className={`absolute bottom-1 left-1/2 -translate-x-1/2 w-0.5 h-3 rounded cursor-pointer ${
                        pinB ? 'bg-indigo-400' : 'bg-slate-700 hover:bg-slate-500'
                      }`}
                    />
                    {/* Left pin */}
                    <button
                      type="button"
                      title="Fixar à esquerda"
                      onClick={() =>
                        updateConstraints({
                          horizontal:
                            hc === 'right'
                              ? 'left-right'
                              : hc === 'left-right'
                              ? 'right'
                              : 'left',
                        })
                      }
                      className={`absolute left-1 top-1/2 -translate-y-1/2 h-0.5 w-3 rounded cursor-pointer ${
                        pinL ? 'bg-indigo-400' : 'bg-slate-700 hover:bg-slate-500'
                      }`}
                    />
                    {/* Right pin */}
                    <button
                      type="button"
                      title="Fixar à direita"
                      onClick={() =>
                        updateConstraints({
                          horizontal:
                            hc === 'left'
                              ? 'left-right'
                              : hc === 'left-right'
                              ? 'left'
                              : 'right',
                        })
                      }
                      className={`absolute right-1 top-1/2 -translate-y-1/2 h-0.5 w-3 rounded cursor-pointer ${
                        pinR ? 'bg-indigo-400' : 'bg-slate-700 hover:bg-slate-500'
                      }`}
                    />
                  </div>
                );
              })()}

              <div className="flex-1 space-y-1.5">
                <select
                  value={single.constraints?.horizontal ?? 'left'}
                  onChange={(e) =>
                    updateConstraints({
                      horizontal: e.target.value as HorizontalConstraint,
                    })
                  }
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 outline-none focus:border-indigo-500"
                >
                  <option value="left">Esquerda</option>
                  <option value="right">Direita</option>
                  <option value="left-right">Esq. e Dir.</option>
                  <option value="center">Centro H</option>
                  <option value="scale">Escala H</option>
                </select>
                <select
                  value={single.constraints?.vertical ?? 'top'}
                  onChange={(e) =>
                    updateConstraints({
                      vertical: e.target.value as VerticalConstraint,
                    })
                  }
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 outline-none focus:border-indigo-500"
                >
                  <option value="top">Topo</option>
                  <option value="bottom">Base</option>
                  <option value="top-bottom">Topo e Base</option>
                  <option value="center">Centro V</option>
                  <option value="scale">Escala V</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Shape-specific controls */}
        {single?.type === 'polygon' && (
          <div className="space-y-2 border-t border-slate-800/80 pt-3">
            <p className="text-[11px] font-semibold text-slate-400">Polígono</p>
            <NumberField
              label="L"
              value={single.sides ?? 3}
              min={3}
              max={24}
              onChange={(sides) =>
                patchSelected({ sides: Math.max(3, Math.min(24, Math.round(sides))) })
              }
            />
          </div>
        )}

        {single?.type === 'star' && (
          <div className="space-y-2 border-t border-slate-800/80 pt-3">
            <p className="text-[11px] font-semibold text-slate-400">Estrela</p>
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                label="P"
                value={single.starPoints ?? 5}
                min={3}
                max={20}
                onChange={(starPoints) =>
                  patchSelected({
                    starPoints: Math.max(3, Math.min(20, Math.round(starPoints))),
                  })
                }
              />
              <NumberField
                label="%"
                value={Math.round((single.starInnerRadius ?? 0.42) * 100)}
                min={10}
                max={90}
                onChange={(pct) =>
                  patchSelected({
                    starInnerRadius: Math.max(0.1, Math.min(0.9, pct / 100)),
                  })
                }
              />
            </div>
          </div>
        )}

        {/* Typography */}
        {single?.type === 'text' && (
          <div className="space-y-2 border-t border-slate-800/80 pt-3">
            <p className="text-[11px] font-semibold text-slate-400">Tipografia</p>
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                label="T"
                value={single.fontSize ?? 20}
                min={8}
                max={200}
                onChange={(fontSize) =>
                  patchSelected({ fontSize: Math.max(8, fontSize) })
                }
              />
              <select
                value={single.fontWeight ?? 600}
                onChange={(e) =>
                  patchSelected({ fontWeight: Number(e.target.value) })
                }
                className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-indigo-500"
              >
                <option value={400}>Regular</option>
                <option value={500}>Medium</option>
                <option value={600}>SemiBold</option>
                <option value={700}>Bold</option>
                <option value={800}>ExtraBold</option>
              </select>
            </div>
            <div className="flex items-center gap-1">
              {(['left', 'center', 'right'] as const).map((align) => (
                <button
                  key={align}
                  type="button"
                  onClick={() => patchSelected({ textAlign: align })}
                  className={`flex-1 flex items-center justify-center py-1.5 rounded-lg border text-xs cursor-pointer ${
                    (single.textAlign ?? 'left') === align
                      ? 'border-indigo-500 bg-indigo-500/20 text-white'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {align === 'left' && <AlignLeft className="h-3.5 w-3.5" />}
                  {align === 'center' && <AlignCenter className="h-3.5 w-3.5" />}
                  {align === 'right' && <AlignRight className="h-3.5 w-3.5" />}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Appearance: Opacity & Fill */}
        <div className="space-y-2 border-t border-slate-800/80 pt-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold text-slate-400">Opacidade</p>
            <span className="text-[11px] font-mono text-slate-300">
              {Math.round(primary.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(primary.opacity * 100)}
            onChange={(e) =>
              patchSelected({ opacity: Number(e.target.value) / 100 })
            }
            className="w-full accent-indigo-500 cursor-pointer"
          />

          {primary.type !== 'line' && primary.type !== 'arrow' && primary.type !== 'group' && (
            <div className="pt-1 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-slate-400">
                  {primary.type === 'text' ? 'Cor do Texto' : 'Preenchimento'}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    patchSelected({
                      fill:
                        primary.fill === 'transparent'
                          ? '#6366f1'
                          : 'transparent',
                    })
                  }
                  className="text-[10px] font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer"
                >
                  {primary.fill === 'transparent' ? '+ Adicionar' : 'Remover'}
                </button>
              </div>
              {primary.fill !== 'transparent' && (
                <>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={primary.fill}
                      onChange={(e) =>
                        patchSelected({
                          fill: e.target.value,
                          tokenBindings: {
                            ...primary.tokenBindings,
                            fill: undefined,
                          },
                        })
                      }
                      className="h-7 w-7 rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <input
                      type="text"
                      value={primary.fill}
                      onChange={(e) =>
                        patchSelected({
                          fill: e.target.value,
                          tokenBindings: {
                            ...primary.tokenBindings,
                            fill: undefined,
                          },
                        })
                      }
                      className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-200 outline-none focus:border-indigo-500"
                    />
                  </div>
                  {colorTokens.length > 0 && (
                    <select
                      value={primary.tokenBindings?.fill ?? ''}
                      onChange={(e) => {
                        const tokId = e.target.value || undefined;
                        const tok = colorTokens.find((t) => t.id === tokId);
                        patchSelected({
                          ...(tok && typeof tok.value === 'string'
                            ? { fill: tok.value }
                            : {}),
                          tokenBindings: {
                            ...primary.tokenBindings,
                            fill: tokId,
                          },
                        });
                      }}
                      className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[10px] text-purple-300 outline-none"
                    >
                      <option value="">Token de Cor (nenhum)</option>
                      {colorTokens.map((t) => (
                        <option key={t.id} value={t.id}>
                          ● {t.name} ({t.value})
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="grid grid-cols-7 gap-1">
                    {DEFAULT_SWATCHES.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => patchSelected({ fill: swatch })}
                        style={{ backgroundColor: swatch }}
                        title={swatch}
                        className={`h-5 w-full rounded border cursor-pointer transition-transform hover:scale-110 ${
                          primary.fill.toLowerCase() === swatch
                            ? 'border-indigo-400 ring-1 ring-indigo-400'
                            : 'border-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Stroke */}
        {primary.type !== 'text' && primary.type !== 'group' && (
          <div className="space-y-2 border-t border-slate-800/80 pt-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold text-slate-400">Borda (Stroke)</p>
              <button
                type="button"
                onClick={() =>
                  patchSelected(
                    primary.stroke === 'transparent' || primary.strokeWidth === 0
                      ? { stroke: '#94a3b8', strokeWidth: 2 }
                      : { stroke: 'transparent', strokeWidth: 0 }
                  )
                }
                className="text-[10px] font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer"
              >
                {primary.stroke === 'transparent' || primary.strokeWidth === 0
                  ? '+ Adicionar'
                  : 'Remover'}
              </button>
            </div>
            {primary.stroke !== 'transparent' && primary.strokeWidth > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={primary.stroke}
                    onChange={(e) => patchSelected({ stroke: e.target.value })}
                    className="h-7 w-7 rounded border border-slate-700 bg-transparent cursor-pointer shrink-0"
                  />
                  <div className="flex-1">
                    <NumberField
                      label="px"
                      value={primary.strokeWidth}
                      min={1}
                      max={40}
                      onChange={(strokeWidth) =>
                        patchSelected({ strokeWidth: Math.max(1, strokeWidth) })
                      }
                    />
                  </div>
                </div>
                <select
                  value={primary.strokeStyle ?? 'solid'}
                  onChange={(e) =>
                    patchSelected({
                      strokeStyle: e.target.value as 'solid' | 'dashed' | 'dotted',
                    })
                  }
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-slate-200 outline-none focus:border-indigo-500"
                >
                  <option value="solid">Sólida</option>
                  <option value="dashed">Tracejada</option>
                  <option value="dotted">Pontilhada</option>
                </select>
              </div>
            )}
          </div>
        )}

        {/* Shadow */}
        {primary.type !== 'group' && (
          <div className="space-y-2 border-t border-slate-800/80 pt-3">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                <Sparkles className="h-3 w-3 text-indigo-400" />
                Sombra (Drop Shadow)
              </span>
              <input
                type="checkbox"
                checked={Boolean(primary.shadow?.enabled)}
                onChange={(e) =>
                  patchSelected({
                    shadow: {
                      enabled: e.target.checked,
                      x: primary.shadow?.x ?? 0,
                      y: primary.shadow?.y ?? 8,
                      blur: primary.shadow?.blur ?? 20,
                      spread: primary.shadow?.spread ?? 0,
                      color: primary.shadow?.color ?? 'rgba(15,23,42,0.28)',
                    },
                  })
                }
                className="accent-indigo-500 cursor-pointer"
              />
            </label>
            {primary.shadow?.enabled && (
              <div className="grid grid-cols-3 gap-1">
                <NumberField
                  label="X"
                  value={primary.shadow.x}
                  onChange={(x) =>
                    patchSelected({ shadow: { ...primary.shadow!, x } })
                  }
                />
                <NumberField
                  label="Y"
                  value={primary.shadow.y}
                  onChange={(y) =>
                    patchSelected({ shadow: { ...primary.shadow!, y } })
                  }
                />
                <NumberField
                  label="B"
                  value={primary.shadow.blur}
                  min={0}
                  onChange={(blur) =>
                    patchSelected({ shadow: { ...primary.shadow!, blur } })
                  }
                />
              </div>
            )}
          </div>
        )}

        {/* Z-Order & Grouping */}
        <div className="space-y-1.5 border-t border-slate-800/80 pt-3">
          <p className="text-[11px] font-semibold text-slate-400">Organização</p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onReorderZ('front')}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 py-1.5 text-[11px] font-medium text-slate-300 cursor-pointer"
            >
              <ArrowUpToLine className="h-3.5 w-3.5" />
              <span>Frente</span>
            </button>
            <button
              type="button"
              onClick={() => onReorderZ('back')}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 py-1.5 text-[11px] font-medium text-slate-300 cursor-pointer"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              <span>Trás</span>
            </button>
          </div>
          {canGroup && (
            <button
              type="button"
              onClick={onGroup}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 hover:bg-indigo-500/25 py-1.5 text-xs font-semibold text-indigo-200 cursor-pointer"
            >
              <Group className="h-3.5 w-3.5" />
              <span>Agrupar (Ctrl+G)</span>
            </button>
          )}
          {canUngroup && (
            <button
              type="button"
              onClick={onUngroup}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer"
            >
              <Ungroup className="h-3.5 w-3.5" />
              <span>Desagrupar</span>
            </button>
          )}
        </div>

        {/* Export Section (PNG 1x/2x/3x, SVG, PDF + Copy as SVG) */}
        <div className="space-y-2 border-t border-slate-800/80 pt-3">
          <div className="flex items-center gap-1.5">
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            <p className="text-[11px] font-semibold text-slate-300">Exportar</p>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
              className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs font-semibold text-slate-200 outline-none focus:border-emerald-500"
            >
              <option value="png">PNG</option>
              <option value="svg">SVG</option>
              <option value="pdf">PDF</option>
            </select>
            {exportFormat === 'png' ? (
              <select
                value={exportScale}
                onChange={(e) =>
                  setExportScale(Number(e.target.value) as ExportScale)
                }
                className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs font-mono text-slate-200 outline-none focus:border-emerald-500"
              >
                <option value={1}>1x</option>
                <option value={2}>2x</option>
                <option value={3}>3x</option>
              </select>
            ) : (
              <div className="flex items-center justify-center rounded-lg border border-slate-800/70 bg-slate-900/40 text-[10px] font-mono text-slate-500">
                {exportFormat === 'svg' ? 'Vetorial' : 'Documento'}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onExportSelection(exportFormat, exportScale)}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 py-1.5 text-xs font-bold text-white shadow-md shadow-emerald-600/20 transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              Exportar {exportFormat.toUpperCase()}
              {exportFormat === 'png' ? ` (${exportScale}x)` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={onCopyAsSvg}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 py-1.5 text-[11px] font-semibold text-slate-300 transition-colors cursor-pointer"
          >
            <Code2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>Copiar como SVG</span>
          </button>
        </div>
      </div>
    </aside>
  );
};

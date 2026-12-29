import React from 'react';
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
} from 'lucide-react';
import {
  DEFAULT_SWATCHES,
  DesignDocument,
  DesignNode,
  FRAME_PRESETS,
  FramePreset,
} from '../../types/design';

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
  onDuplicate,
  onDelete,
  onCreateFramePreset,
  onOpenInFlow,
}) => {
  const selectedNodes = Array.from(selectedIds)
    .map((id) => doc.nodes[id])
    .filter((n): n is DesignNode => Boolean(n));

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
              ['T / I', 'Texto / Imagem'],
              ['Ctrl+D', 'Duplicar seleção'],
              ['Ctrl+G', 'Agrupar / Desagrupar'],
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
                onChange={(width) => patchSelected({ width: Math.max(1, width) })}
              />
              <NumberField
                label="H"
                value={single.height}
                min={1}
                onChange={(height) => patchSelected({ height: Math.max(1, height) })}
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
                    patchSelected({ cornerRadius: Math.max(0, cornerRadius) })
                  }
                />
              )}
            </div>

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
                      onChange={(e) => patchSelected({ fill: e.target.value })}
                      className="h-7 w-7 rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <input
                      type="text"
                      value={primary.fill}
                      onChange={(e) => patchSelected({ fill: e.target.value })}
                      className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-200 outline-none focus:border-indigo-500"
                    />
                  </div>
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
      </div>
    </aside>
  );
};

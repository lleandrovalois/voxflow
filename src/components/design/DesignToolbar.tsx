import React from 'react';
import {
  MousePointer2,
  Hand,
  Frame,
  Square,
  Circle,
  Minus,
  ArrowRight,
  Triangle,
  Star,
  PenTool,
  Type,
  Image as ImageIcon,
  FileCode2,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from 'lucide-react';
import { DesignTool } from '../../types/design';

interface DesignToolbarProps {
  activeTool: DesignTool;
  onSelectTool: (tool: DesignTool) => void;
  onTriggerImageUpload: () => void;
  onTriggerSvgImport: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
  onZoomReset: () => void;
}

interface ToolItem {
  id: DesignTool;
  label: string;
  shortcut: string;
  icon: React.ReactNode;
}

const TOOLS: ToolItem[] = [
  { id: 'select', label: 'Selecionar / Mover', shortcut: 'V', icon: <MousePointer2 className="h-4 w-4" /> },
  { id: 'hand', label: 'Mover Canvas (Pan)', shortcut: 'H', icon: <Hand className="h-4 w-4" /> },
  { id: 'frame', label: 'Frame (Tela)', shortcut: 'F', icon: <Frame className="h-4 w-4" /> },
  { id: 'rectangle', label: 'Retângulo', shortcut: 'R', icon: <Square className="h-4 w-4" /> },
  { id: 'ellipse', label: 'Elipse', shortcut: 'O', icon: <Circle className="h-4 w-4" /> },
  { id: 'line', label: 'Linha', shortcut: 'L', icon: <Minus className="h-4 w-4 -rotate-45" /> },
  { id: 'arrow', label: 'Seta', shortcut: 'Shift+L', icon: <ArrowRight className="h-4 w-4 -rotate-45" /> },
  { id: 'polygon', label: 'Polígono', shortcut: 'Shift+P', icon: <Triangle className="h-4 w-4" /> },
  { id: 'star', label: 'Estrela', shortcut: 'S', icon: <Star className="h-4 w-4" /> },
  { id: 'pen', label: 'Caneta (Pen Tool / Bézier)', shortcut: 'P', icon: <PenTool className="h-4 w-4" /> },
  { id: 'text', label: 'Texto', shortcut: 'T', icon: <Type className="h-4 w-4" /> },
  { id: 'image', label: 'Imagem', shortcut: 'I', icon: <ImageIcon className="h-4 w-4" /> },
];

export const DesignToolbar: React.FC<DesignToolbarProps> = ({
  activeTool,
  onSelectTool,
  onTriggerImageUpload,
  onTriggerSvgImport,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomFit,
  onZoomReset,
}) => {
  return (
    <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-slate-700/80 bg-slate-900/95 backdrop-blur-xl px-2 py-1.5 shadow-2xl shadow-black/50">
      {/* Tool buttons */}
      <div className="flex items-center gap-0.5">
        {TOOLS.map((tool, idx) => {
          const active = activeTool === tool.id;
          return (
            <React.Fragment key={tool.id}>
              {(idx === 2 || idx === 3 || idx === 10) && (
                <div className="h-5 w-px bg-slate-800 mx-1" />
              )}
              <button
                type="button"
                onClick={() => {
                  if (tool.id === 'image') {
                    onTriggerImageUpload();
                  } else {
                    onSelectTool(tool.id);
                  }
                }}
                title={`${tool.label} (${tool.shortcut})`}
                className={`relative flex items-center justify-center h-8 w-8 rounded-xl transition-all cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/35'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {tool.icon}
              </button>
            </React.Fragment>
          );
        })}
        <button
          type="button"
          onClick={onTriggerSvgImport}
          title="Importar arquivo SVG (ou cole código SVG com Ctrl+V)"
          className="relative flex items-center justify-center h-8 w-8 rounded-xl text-slate-300 hover:bg-slate-800 hover:text-emerald-300 transition-colors cursor-pointer"
        >
          <FileCode2 className="h-4 w-4" />
        </button>
      </div>

      <div className="h-5 w-px bg-slate-800 mx-1.5" />

      {/* Undo / Redo */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Desfazer (Ctrl+Z)"
          className="flex items-center justify-center h-8 w-8 rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Refazer (Ctrl+Shift+Z)"
          className="flex items-center justify-center h-8 w-8 rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Redo2 className="h-4 w-4" />
        </button>
      </div>

      <div className="h-5 w-px bg-slate-800 mx-1.5" />

      {/* Zoom controls */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={onZoomOut}
          title="Diminuir zoom"
          className="flex items-center justify-center h-8 w-7 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onZoomReset}
          title="Redefinir zoom para 100% (Shift+0)"
          className="px-1.5 h-8 rounded-lg text-[11px] font-mono font-semibold text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer min-w-[46px] text-center"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={onZoomIn}
          title="Aumentar zoom"
          className="flex items-center justify-center h-8 w-7 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onZoomFit}
          title="Enquadrar tudo (Shift+1)"
          className="flex items-center justify-center h-8 w-7 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

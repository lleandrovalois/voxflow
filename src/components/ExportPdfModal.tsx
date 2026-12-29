import React, { useState } from 'react';
import {
  X,
  FileDown,
  Loader2,
  RectangleHorizontal,
  RectangleVertical,
  Map as MapIcon,
  MousePointerClick,
  MessageSquare,
  FileText,
  Building2,
} from 'lucide-react';
import { ProtoProject } from '../types/project';
import { hasCompanyData } from '../storage/db';
import {
  DEFAULT_PDF_OPTIONS,
  exportProjectToPdf,
  PdfExportOptions,
} from '../utils/pdfExporter';

interface ExportPdfModalProps {
  project: ProtoProject;
  onOpenCompanySettings: () => void;
  onSuccess: () => void;
  onClose: () => void;
}

export const ExportPdfModal: React.FC<ExportPdfModalProps> = ({
  project,
  onOpenCompanySettings,
  onSuccess,
  onClose,
}) => {
  const [options, setOptions] = useState<PdfExportOptions>(DEFAULT_PDF_OPTIONS);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const estimatedPages =
    (options.includeCover ? 1 : 0) +
    (options.includeFlowMap ? 1 : 0) +
    project.screens.length;

  const handleExport = async () => {
    setExporting(true);
    setError(null);
    try {
      await exportProjectToPdf(project, options);
      onSuccess();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro inesperado ao gerar o PDF.'
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center">
              <FileDown className="h-4.5 w-4.5 text-rose-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Exportar Apresentação em PDF
              </h2>
              <p className="text-xs text-slate-400">
                Gera documento pronto para envio e homologação
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Orientation */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              Formato da página (A4)
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  setOptions((o) => ({ ...o, orientation: 'landscape' }))
                }
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                  options.orientation === 'landscape'
                    ? 'border-indigo-500 bg-indigo-500/15 text-white ring-1 ring-indigo-500/50'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                }`}
              >
                <RectangleHorizontal className="h-5 w-5 text-indigo-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold">Paisagem</div>
                  <div className="text-[11px] text-slate-400">Estilo slides</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setOptions((o) => ({ ...o, orientation: 'portrait' }))
                }
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                  options.orientation === 'portrait'
                    ? 'border-indigo-500 bg-indigo-500/15 text-white ring-1 ring-indigo-500/50'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                }`}
              >
                <RectangleVertical className="h-5 w-5 text-indigo-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold">Retrato</div>
                  <div className="text-[11px] text-slate-400">Documento</div>
                </div>
              </button>
            </div>
          </div>

          {/* Toggle Options */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              Conteúdo do PDF
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 cursor-pointer hover:border-slate-700">
              <span className="flex items-center gap-2.5 text-xs font-medium text-slate-200">
                <FileText className="h-4 w-4 text-indigo-400" />
                Capa com resumo e tabela de status
              </span>
              <input
                type="checkbox"
                checked={options.includeCover}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, includeCover: e.target.checked }))
                }
                className="h-4 w-4 accent-indigo-600 rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 cursor-pointer hover:border-slate-700">
              <span className="flex items-center gap-2.5 text-xs font-medium text-slate-200">
                <MapIcon className="h-4 w-4 text-violet-400" />
                Mapa visual vetorial em alta definição
              </span>
              <input
                type="checkbox"
                checked={options.includeFlowMap}
                onChange={(e) =>
                  setOptions((o) => ({
                    ...o,
                    includeFlowMap: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-indigo-600 rounded cursor-pointer"
              />
            </label>

            {options.includeFlowMap && (
              <label className="flex items-center justify-between gap-3 rounded-xl border border-violet-500/25 bg-violet-500/5 px-3.5 py-2 cursor-pointer hover:border-violet-500/40 ml-4">
                <span className="text-[11px] font-medium text-violet-200">
                  Usar folha A3 ampla para o mapa (ideal p/ zoom)
                </span>
                <input
                  type="checkbox"
                  checked={options.largeFlowMapPage}
                  onChange={(e) =>
                    setOptions((o) => ({
                      ...o,
                      largeFlowMapPage: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-violet-500 rounded cursor-pointer"
                />
              </label>
            )}

            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 cursor-pointer hover:border-slate-700">
              <span className="flex items-center gap-2.5 text-xs font-medium text-slate-200">
                <MousePointerClick className="h-4 w-4 text-sky-400" />
                Destacar hotspots (#1, #2...) sobre os prints
              </span>
              <input
                type="checkbox"
                checked={options.showHotspotsOnPrints}
                onChange={(e) =>
                  setOptions((o) => ({
                    ...o,
                    showHotspotsOnPrints: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-indigo-600 rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 cursor-pointer hover:border-slate-700">
              <span className="flex items-center gap-2.5 text-xs font-medium text-slate-200">
                <MessageSquare className="h-4 w-4 text-amber-400" />
                Exibir pins de comentário sobre os prints
              </span>
              <input
                type="checkbox"
                checked={options.showCommentPinsOnPrints}
                onChange={(e) =>
                  setOptions((o) => ({
                    ...o,
                    showCommentPinsOnPrints: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-indigo-600 rounded cursor-pointer"
              />
            </label>

            {/* Company Branding Row */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 text-xs font-medium text-slate-200 cursor-pointer flex-1 min-w-0">
                  <Building2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    Incluir marca e dados da empresa
                  </span>
                </label>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenCompanySettings}
                    className="rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-indigo-300 cursor-pointer"
                  >
                    {hasCompanyData(project.company) ? 'Editar' : 'Configurar'}
                  </button>
                  <input
                    type="checkbox"
                    checked={options.includeCompanyBranding}
                    onChange={(e) =>
                      setOptions((o) => ({
                        ...o,
                        includeCompanyBranding: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-indigo-600 rounded cursor-pointer"
                  />
                </div>
              </div>
              {hasCompanyData(project.company) && project.company ? (
                <div className="flex items-center gap-2.5 pt-1 border-t border-slate-800/80">
                  {project.company.logoDataUrl && (
                    <div className="h-7 px-1.5 rounded bg-white flex items-center justify-center shrink-0">
                      <img
                        src={project.company.logoDataUrl}
                        alt=""
                        className="max-h-5 max-w-[64px] object-contain"
                      />
                    </div>
                  )}
                  <div className="min-w-0 text-[11px] text-slate-400 truncate">
                    <span className="font-semibold text-slate-200">
                      {project.company.name || 'Marca configurada'}
                    </span>
                    {project.company.document
                      ? ` · ${project.company.document}`
                      : ''}
                    {project.company.website
                      ? ` · ${project.company.website}`
                      : ''}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Nenhuma empresa configurada. Clique em "Configurar" para adicionar logotipo e dados.
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/50 flex items-center justify-between">
          <span className="text-xs text-slate-400">
            ~{estimatedPages} {estimatedPages === 1 ? 'página' : 'páginas'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={exporting}
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={exporting || project.screens.length === 0}
              onClick={handleExport}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-indigo-600/25 cursor-pointer"
            >
              {exporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Gerando PDF...
                </>
              ) : (
                <>
                  <FileDown className="h-4 w-4" />
                  Baixar PDF
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

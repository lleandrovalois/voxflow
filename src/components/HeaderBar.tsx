import React, { useRef, useState } from 'react';
import {
  Play,
  Plus,
  FolderKanban,
  Download,
  Upload,
  LayoutGrid,
  FileText,
  FileDown,
  Layers,
  Check,
  Pencil,
  Building2,
  GitBranch,
  PenTool,
} from 'lucide-react';
import { ProtoProject } from '../types/project';
import { hasCompanyData } from '../storage/db';

interface HeaderBarProps {
  project: ProtoProject;
  workspaceMode: 'flow' | 'design';
  onChangeWorkspaceMode: (mode: 'flow' | 'design') => void;
  onRenameProject: (newName: string) => void;
  onOpenProjects: () => void;
  onOpenCompanySettings: () => void;
  onAddScreens: (files: FileList | File[]) => void;
  onAutoLayout: () => void;
  onExportJson: () => void;
  onExportPdf: () => void;
  onImportJson: (file: File) => void;
  onCopyReport: () => void;
  onStartPresentation: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  project,
  workspaceMode,
  onChangeWorkspaceMode,
  onRenameProject,
  onOpenProjects,
  onOpenCompanySettings,
  onAddScreens,
  onAutoLayout,
  onExportJson,
  onExportPdf,
  onImportJson,
  onCopyReport,
  onStartPresentation,
}) => {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(project.name);

  const total = project.screens.length;
  const approved = project.screens.filter((s) => s.status === 'approved').length;
  const changes = project.screens.filter(
    (s) => s.status === 'changes_requested'
  ).length;
  const inReview = project.screens.filter((s) => s.status === 'in_review').length;

  const commitTitle = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== project.name) {
      onRenameProject(trimmed);
    } else {
      setDraftTitle(project.name);
    }
    setEditingTitle(false);
  };

  return (
    <header className="h-15 shrink-0 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md px-4 flex items-center justify-between gap-3 z-30">
      {/* Left: Brand & Project Selector */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenProjects}
          className="flex items-center gap-2.5 group cursor-pointer shrink-0"
          title="Gerenciar projetos"
        >
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/20 group-hover:scale-105 transition-transform">
            <Layers className="h-5 w-5 text-white" />
          </div>
          <div className="hidden sm:flex flex-col text-left leading-none">
            <span className="text-sm font-extrabold tracking-tight text-white">
              VoxFlow
            </span>
            <span className="text-[10px] font-medium text-indigo-300/80 mt-0.5">
              Homologação
            </span>
          </div>
        </button>

        <div className="h-6 w-px bg-slate-800 shrink-0" />

        <button
          type="button"
          onClick={onOpenProjects}
          className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors cursor-pointer shrink-0"
          title="Trocar ou criar projeto"
        >
          <FolderKanban className="h-3.5 w-3.5 text-indigo-400" />
          <span className="hidden md:inline">Projetos</span>
        </button>

        {editingTitle ? (
          <div className="flex items-center gap-1.5 min-w-0">
            <input
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle();
                if (e.key === 'Escape') {
                  setDraftTitle(project.name);
                  setEditingTitle(false);
                }
              }}
              className="bg-slate-900 border border-indigo-500 rounded-lg px-2.5 py-1 text-sm font-semibold text-white outline-none w-56 sm:w-72"
            />
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                commitTitle();
              }}
              className="p-1 rounded-md bg-indigo-600 text-white hover:bg-indigo-500 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftTitle(project.name);
              setEditingTitle(true);
            }}
            className="flex items-center gap-1.5 group min-w-0 rounded-lg px-2 py-1 hover:bg-slate-900 transition-colors cursor-pointer"
            title="Clique para renomear o projeto"
          >
            <span className="text-sm font-semibold text-slate-100 truncate max-w-[160px] sm:max-w-[260px]">
              {project.name}
            </span>
            <Pencil className="h-3 w-3 text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </button>
        )}
      </div>

      {/* Center: Mode Switcher (Fluxo / Design) + Homologation Status Summary */}
      <div className="flex items-center gap-3 shrink-0">
        <div
          className="flex items-center rounded-xl border border-slate-800 bg-slate-900/90 p-1"
          role="tablist"
          aria-label="Modo de trabalho"
        >
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === 'flow'}
            onClick={() => onChangeWorkspaceMode('flow')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
              workspaceMode === 'flow'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span>Fluxo</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === 'design'}
            onClick={() => onChangeWorkspaceMode('design')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
              workspaceMode === 'design'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PenTool className="h-3.5 w-3.5" />
            <span>Design</span>
          </button>
        </div>

        {total > 0 && (
          <div
            className="hidden 2xl:flex items-center gap-3 rounded-xl border border-slate-800/90 bg-slate-900/70 px-3.5 py-1.5"
            title="Progresso de homologação das telas"
          >
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-emerald-400">
                {approved}/{total}
              </span>
              <span className="text-slate-400">aprovadas</span>
            </div>
            <div className="w-24 h-2 rounded-full bg-slate-800 overflow-hidden flex">
              {approved > 0 && (
                <div
                  className="bg-emerald-500 h-full transition-all"
                  style={{ width: `${(approved / total) * 100}%` }}
                />
              )}
              {inReview > 0 && (
                <div
                  className="bg-amber-400 h-full transition-all"
                  style={{ width: `${(inReview / total) * 100}%` }}
                />
              )}
              {changes > 0 && (
                <div
                  className="bg-rose-500 h-full transition-all"
                  style={{ width: `${(changes / total) * 100}%` }}
                />
              )}
            </div>
            {changes > 0 && (
              <span className="text-[11px] font-medium text-rose-400">
                {changes} {changes === 1 ? 'ajuste' : 'ajustes'}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onAddScreens(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onImportJson(file);
              e.target.value = '';
            }
          }}
        />

        <button
          type="button"
          onClick={() => imageInputRef.current?.click()}
          className="flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
          title="Anexar prints de telas (ou arraste/cole com Ctrl+V)"
        >
          <Plus className="h-3.5 w-3.5 text-indigo-400" />
          <span>Anexar Prints</span>
        </button>

        <button
          type="button"
          onClick={onOpenCompanySettings}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
            hasCompanyData(project.company)
              ? 'border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-200'
              : 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300'
          }`}
          title="Configurar marca e dados da empresa para apresentação e PDF"
        >
          {project.company?.logoDataUrl ? (
            <span className="h-4 w-4 rounded bg-white/95 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={project.company.logoDataUrl}
                alt=""
                className="max-h-full max-w-full object-contain"
              />
            </span>
          ) : (
            <Building2 className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
          )}
          <span className="hidden lg:inline max-w-[110px] truncate">
            {project.company?.name?.trim() || 'Empresa'}
          </span>
        </button>

        <button
          type="button"
          onClick={onAutoLayout}
          disabled={total < 2}
          className="hidden sm:flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
          title="Organizar telas automaticamente da esquerda para a direita"
        >
          <LayoutGrid className="h-3.5 w-3.5 text-slate-400" />
          <span className="hidden lg:inline">Organizar</span>
        </button>

        <button
          type="button"
          onClick={onExportPdf}
          disabled={total === 0}
          className="flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 disabled:cursor-not-allowed px-2.5 py-1.5 text-xs font-semibold text-rose-200 transition-colors cursor-pointer"
          title="Exportar apresentação e fluxo em PDF"
        >
          <FileDown className="h-3.5 w-3.5 text-rose-400" />
          <span className="hidden sm:inline">PDF</span>
        </button>

        <button
          type="button"
          onClick={onCopyReport}
          disabled={total === 0}
          className="hidden md:flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
          title="Copiar ata de homologação em Markdown"
        >
          <FileText className="h-3.5 w-3.5 text-slate-400" />
          <span className="hidden lg:inline">Ata</span>
        </button>

        <div className="hidden sm:flex items-center rounded-lg border border-slate-800 bg-slate-900 overflow-hidden">
          <button
            type="button"
            onClick={onExportJson}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
            title="Exportar projeto (.voxflow.json)"
          >
            <Download className="h-3.5 w-3.5 text-slate-400" />
          </button>
          <div className="h-4 w-px bg-slate-800" />
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer"
            title="Importar projeto (.voxflow.json)"
          >
            <Upload className="h-3.5 w-3.5 text-slate-400" />
          </button>
        </div>

        <button
          type="button"
          onClick={onStartPresentation}
          disabled={total === 0}
          className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40 disabled:cursor-not-allowed px-3.5 py-1.5 text-xs font-bold text-white shadow-lg shadow-indigo-600/25 transition-all cursor-pointer"
          title="Iniciar modo apresentação e homologação ao vivo"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Apresentar</span>
        </button>
      </div>
    </header>
  );
};

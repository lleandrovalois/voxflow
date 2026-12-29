import React, { useRef, useState } from 'react';
import {
  X,
  Plus,
  Sparkles,
  Trash2,
  Copy,
  Upload,
  CheckCircle2,
  FolderOpen,
  Layers,
} from 'lucide-react';
import { ProtoProject } from '../types/project';

interface ProjectManagerModalProps {
  projects: ProtoProject[];
  activeProjectId: string;
  onSelect: (projectId: string) => void;
  onCreate: (name: string, description: string) => void;
  onCreateDemo: () => void;
  onDuplicate: (project: ProtoProject) => void;
  onDelete: (projectId: string) => void;
  onImportFile: (file: File) => void;
  onClose: () => void;
}

export const ProjectManagerModal: React.FC<ProjectManagerModalProps> = ({
  projects,
  activeProjectId,
  onSelect,
  onCreate,
  onCreateDemo,
  onDuplicate,
  onDelete,
  onImportFile,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate(name.trim(), description.trim());
    setName('');
    setDescription('');
    setShowCreateForm(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center">
              <FolderOpen className="h-4.5 w-4.5 text-indigo-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Projetos de Homologação
              </h2>
              <p className="text-xs text-slate-400">
                Salvos localmente no seu navegador (IndexedDB)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Actions Bar */}
        <div className="px-6 py-3.5 bg-slate-950/40 border-b border-slate-800/80 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo Projeto em Branco
          </button>
          <button
            type="button"
            onClick={() => {
              onCreateDemo();
              onClose();
            }}
            className="flex items-center gap-1.5 rounded-lg border border-violet-500/30 bg-violet-500/10 hover:bg-violet-500/20 px-3.5 py-2 text-xs font-semibold text-violet-300 transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Criar Projeto Exemplo
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors cursor-pointer ml-auto"
          >
            <Upload className="h-3.5 w-3.5" />
            Importar .json
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                onImportFile(f);
                e.target.value = '';
                onClose();
              }
            }}
          />
        </div>

        {/* Create New Form */}
        {showCreateForm && (
          <form
            onSubmit={handleSubmit}
            className="px-6 py-4 bg-indigo-950/20 border-b border-indigo-500/20 space-y-3"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Nome da apresentação / projeto
              </label>
              <input
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: App Mobile — Fluxo de Checkout v3"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Objetivo da homologação (opcional)
              </label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex: Validar nova jornada de pagamento via Pix e cartão"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer"
              >
                Criar Projeto
              </button>
            </div>
          </form>
        )}

        {/* Project List */}
        <div className="p-4 overflow-y-auto space-y-2 flex-1">
          {projects.map((proj) => {
            const isActive = proj.id === activeProjectId;
            const approved = proj.screens.filter(
              (s) => s.status === 'approved'
            ).length;
            return (
              <div
                key={proj.id}
                onClick={() => {
                  onSelect(proj.id);
                  onClose();
                }}
                className={`group rounded-xl border p-3.5 transition-all cursor-pointer flex items-center justify-between gap-4 ${
                  isActive
                    ? 'border-indigo-500/60 bg-indigo-500/10'
                    : 'border-slate-800 bg-slate-950/50 hover:border-slate-700 hover:bg-slate-800/50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white truncate">
                      {proj.name}
                    </span>
                    {isActive && (
                      <span className="rounded-full bg-indigo-500/20 border border-indigo-500/40 px-2 py-0.5 text-[10px] font-bold text-indigo-300 uppercase">
                        Ativo
                      </span>
                    )}
                  </div>
                  {proj.description && (
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {proj.description}
                    </p>
                  )}
                  <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <Layers className="h-3 w-3 text-slate-500" />
                      {proj.screens.length}{' '}
                      {proj.screens.length === 1 ? 'tela' : 'telas'}
                    </span>
                    <span className="flex items-center gap-1 text-emerald-400/90">
                      <CheckCircle2 className="h-3 w-3" />
                      {approved} aprovadas
                    </span>
                    <span className="text-slate-500">
                      Atualizado em{' '}
                      {new Date(proj.updatedAt).toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                </div>

                <div
                  className="flex items-center gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onDuplicate(proj)}
                    className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Duplicar projeto"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  {projects.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Excluir o projeto "${proj.name}" permanentemente?`
                          )
                        ) {
                          onDelete(proj.id);
                        }
                      }}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Excluir projeto"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

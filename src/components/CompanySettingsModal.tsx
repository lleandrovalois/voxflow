import React, { useRef, useState } from 'react';
import {
  X,
  Building2,
  Upload,
  Trash2,
  Globe,
  Mail,
  Phone,
  MapPin,
  FileBadge,
  Palette,
  Check,
  Sparkles,
} from 'lucide-react';
import { CompanyInfo } from '../types/project';
import { readLogoFile } from '../utils/imageHelpers';
import { hasCompanyData } from '../storage/db';

interface CompanySettingsModalProps {
  company?: CompanyInfo;
  projectName: string;
  onSave: (company: CompanyInfo | undefined, saveAsDefault: boolean) => void;
  onClose: () => void;
}

const PRESET_COLORS = [
  '#4f46e5', // Indigo
  '#2563eb', // Blue
  '#0891b2', // Cyan
  '#059669', // Emerald
  '#7c3aed', // Violet
  '#e11d48', // Rose
  '#ea580c', // Orange
  '#0f172a', // Slate
];

export const CompanySettingsModal: React.FC<CompanySettingsModalProps> = ({
  company,
  projectName,
  onSave,
  onClose,
}) => {
  const [form, setForm] = useState<CompanyInfo>({
    name: company?.name ?? '',
    logoDataUrl: company?.logoDataUrl ?? '',
    tagline: company?.tagline ?? '',
    document: company?.document ?? '',
    email: company?.email ?? '',
    phone: company?.phone ?? '',
    website: company?.website ?? '',
    address: company?.address ?? '',
    primaryColor: company?.primaryColor || '#4f46e5',
  });
  const [saveAsDefault, setSaveAsDefault] = useState(true);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [draggingLogo, setDraggingLogo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleLogoFiles = async (files: FileList | File[]) => {
    const file = Array.from(files).find((f) => f.type.startsWith('image/'));
    if (!file) {
      setLogoError('Selecione um arquivo de imagem (PNG, JPG, WebP ou SVG).');
      return;
    }
    setLogoError(null);
    try {
      const dataUrl = await readLogoFile(file);
      setForm((prev) => ({ ...prev, logoDataUrl: dataUrl }));
    } catch (err) {
      setLogoError(
        err instanceof Error ? err.message : 'Erro ao carregar logotipo.'
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: CompanyInfo = {
      name: form.name.trim(),
      logoDataUrl: form.logoDataUrl || undefined,
      tagline: form.tagline?.trim() || undefined,
      document: form.document?.trim() || undefined,
      email: form.email?.trim() || undefined,
      phone: form.phone?.trim() || undefined,
      website: form.website?.trim() || undefined,
      address: form.address?.trim() || undefined,
      primaryColor: form.primaryColor || '#4f46e5',
    };
    onSave(hasCompanyData(cleaned) ? cleaned : undefined, saveAsDefault);
    onClose();
  };

  const handleClear = () => {
    setForm({
      name: '',
      logoDataUrl: '',
      tagline: '',
      document: '',
      email: '',
      phone: '',
      website: '',
      address: '',
      primaryColor: '#4f46e5',
    });
  };

  const accent = form.primaryColor || '#4f46e5';

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className="h-9 w-9 rounded-xl border flex items-center justify-center"
              style={{
                backgroundColor: `${accent}22`,
                borderColor: `${accent}55`,
              }}
            >
              <Building2 className="h-4.5 w-4.5" style={{ color: accent }} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Marca e Dados da Empresa
              </h2>
              <p className="text-xs text-slate-400">
                Exibidos no modo apresentação, no PDF e na ata de homologação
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

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Live Brand Preview */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 overflow-hidden">
            <div className="px-3.5 py-2 border-b border-slate-800/80 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 text-indigo-400" />
                Pré-visualização do cabeçalho (Apresentação e PDF)
              </span>
              <span className="text-[10px] text-slate-500 truncate max-w-[200px]">
                {projectName}
              </span>
            </div>
            <div className="p-4 flex items-center justify-between gap-4 relative">
              <div
                className="absolute bottom-0 left-0 right-0 h-0.5"
                style={{ backgroundColor: accent }}
              />
              <div className="flex items-center gap-3 min-w-0">
                {form.logoDataUrl ? (
                  <div className="h-11 px-2.5 rounded-lg bg-white flex items-center justify-center shrink-0 shadow-sm">
                    <img
                      src={form.logoDataUrl}
                      alt="Logo preview"
                      className="max-h-8 max-w-[110px] w-auto object-contain"
                    />
                  </div>
                ) : (
                  <div
                    className="h-11 w-11 rounded-lg flex items-center justify-center shrink-0 text-white font-bold text-sm"
                    style={{ backgroundColor: accent }}
                  >
                    {(form.name.trim()[0] || 'E').toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">
                    {form.name.trim() || 'Nome da sua empresa'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {form.tagline?.trim() ||
                      form.website?.trim() ||
                      form.email?.trim() ||
                      'Slogan ou contato da empresa'}
                  </div>
                </div>
              </div>
              <div className="hidden sm:flex flex-col items-end text-[10px] text-slate-400 shrink-0">
                {form.document?.trim() && <span>{form.document.trim()}</span>}
                {form.phone?.trim() && <span>{form.phone.trim()}</span>}
              </div>
            </div>
          </div>

          {/* Logo Upload + Brand Color Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Logo Dropzone */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Logotipo / Marca
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    handleLogoFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDraggingLogo(true);
                }}
                onDragLeave={() => setDraggingLogo(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDraggingLogo(false);
                  if (e.dataTransfer.files?.length) {
                    handleLogoFiles(e.dataTransfer.files);
                  }
                }}
                className={`rounded-xl border-2 border-dashed p-3 transition-colors ${
                  draggingLogo
                    ? 'border-indigo-400 bg-indigo-500/10'
                    : 'border-slate-700 bg-slate-950/60 hover:border-slate-600'
                }`}
              >
                {form.logoDataUrl ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="h-14 flex-1 rounded-lg bg-white/95 p-2 flex items-center justify-center overflow-hidden">
                      <img
                        src={form.logoDataUrl}
                        alt="Logo da empresa"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                      >
                        Trocar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, logoDataUrl: '' }))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-[11px] font-semibold text-rose-300 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remover
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer"
                  >
                    <Upload className="h-5 w-5 text-indigo-400" />
                    <span className="text-xs font-semibold text-slate-200">
                      Enviar logotipo
                    </span>
                    <span className="text-[11px] text-slate-500">
                      PNG transparente, SVG, JPG ou WebP
                    </span>
                  </button>
                )}
              </div>
              {logoError && (
                <p className="text-[11px] text-rose-400 mt-1.5">{logoError}</p>
              )}
            </div>

            {/* Brand Accent Color */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-indigo-400" />
                  Cor principal da marca
                </span>
              </label>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-3">
                <div className="flex items-center gap-2 flex-wrap">
                  {PRESET_COLORS.map((hex) => {
                    const selected =
                      accent.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, primaryColor: hex }))
                        }
                        style={{ backgroundColor: hex }}
                        className={`h-7 w-7 rounded-lg flex items-center justify-center transition-transform cursor-pointer ${
                          selected
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-950 scale-105'
                            : 'hover:scale-105'
                        }`}
                        title={hex}
                      >
                        {selected && <Check className="h-3.5 w-3.5 text-white" />}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={accent}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        primaryColor: e.target.value,
                      }))
                    }
                    className="h-8 w-10 rounded-lg border border-slate-700 bg-slate-900 cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={form.primaryColor || ''}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        primaryColor: e.target.value,
                      }))
                    }
                    placeholder="#4f46e5"
                    maxLength={7}
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-white outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Company Identification Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Nome da empresa / Razão social
              </label>
              <input
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Ex: Acme Tecnologia Ltda."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Slogan / Departamento (opcional)
              </label>
              <input
                value={form.tagline || ''}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, tagline: e.target.value }))
                }
                placeholder="Ex: Produto & Engenharia Digital"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                <FileBadge className="h-3.5 w-3.5 text-slate-500" />
                CNPJ / Registro (opcional)
              </label>
              <input
                value={form.document || ''}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, document: e.target.value }))
                }
                placeholder="Ex: 00.000.000/0001-00"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-slate-500" />
                E-mail de contato
              </label>
              <input
                type="email"
                value={form.email || ''}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, email: e.target.value }))
                }
                placeholder="contato@empresa.com.br"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-slate-500" />
                Telefone / WhatsApp
              </label>
              <input
                value={form.phone || ''}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, phone: e.target.value }))
                }
                placeholder="(11) 99999-9999"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-slate-500" />
                Website
              </label>
              <input
                value={form.website || ''}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, website: e.target.value }))
                }
                placeholder="www.empresa.com.br"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-500" />
                Endereço / Cidade
              </label>
              <input
                value={form.address || ''}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, address: e.target.value }))
                }
                placeholder="São Paulo, SP"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 cursor-pointer hover:border-slate-700">
            <span className="text-xs font-medium text-slate-200">
              Salvar estes dados como padrão para novos projetos
            </span>
            <input
              type="checkbox"
              checked={saveAsDefault}
              onChange={(e) => setSaveAsDefault(e.target.checked)}
              className="h-4 w-4 accent-indigo-600 rounded cursor-pointer"
            />
          </label>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/50 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleClear}
            className="text-xs font-medium text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
          >
            Limpar dados
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-indigo-600/25 cursor-pointer"
            >
              <Check className="h-4 w-4" />
              Salvar Marca
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

import type { DesignDocument } from './design';

export type HomologationStatus =
  | 'pending'
  | 'in_review'
  | 'approved'
  | 'changes_requested';

export type FlowEdgeKind = 'primary' | 'alternative' | 'error';

export type CommentCategory = 'ux' | 'business_rule' | 'question' | 'approval';

export interface Hotspot {
  id: string;
  label: string;
  /** Normalized coordinates (0 to 100 percentages relative to screenshot dimensions) */
  x: number;
  y: number;
  width: number;
  height: number;
  targetScreenId: string;
  edgeKind: FlowEdgeKind;
}

export interface CommentPin {
  id: string;
  /** Normalized coordinates (0 to 100 percentages relative to screenshot dimensions) */
  x: number;
  y: number;
  author: string;
  text: string;
  category: CommentCategory;
  resolved: boolean;
  createdAt: string;
}

export interface ScreenNode {
  id: string;
  title: string;
  description: string;
  imageDataUrl: string;
  imageWidth: number;
  imageHeight: number;
  /** Position on the flow canvas in world pixels */
  x: number;
  y: number;
  status: HomologationStatus;
  isStart?: boolean;
  hotspots: Hotspot[];
  comments: CommentPin[];
  /** Links this screen to a top-level Frame in the unified Design Studio */
  designFrameId?: string;
  updatedAt: string;
}

export interface FlowEdge {
  id: string;
  sourceScreenId: string;
  targetScreenId: string;
  label: string;
  kind: FlowEdgeKind;
  /** Optional link to a hotspot on the source screen that drives this edge */
  hotspotId?: string;
}

export interface CompanyInfo {
  name: string;
  logoDataUrl?: string;
  tagline?: string;
  document?: string;
  email?: string;
  phone?: string;
  website?: string;
  address?: string;
  primaryColor?: string;
}

export interface ProtoProject {
  id: string;
  name: string;
  description: string;
  company?: CompanyInfo;
  screens: ScreenNode[];
  edges: FlowEdge[];
  /** Unified Figma-style vector & UI design document */
  design?: DesignDocument;
  createdAt: string;
  updatedAt: string;
}

export const STATUS_CONFIG: Record<
  HomologationStatus,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    dotClass: string;
    ringClass: string;
  }
> = {
  pending: {
    label: 'Pendente',
    shortLabel: 'Pendente',
    badgeClass: 'bg-slate-800/90 text-slate-300 border-slate-700',
    dotClass: 'bg-slate-400',
    ringClass: 'ring-slate-600/50',
  },
  in_review: {
    label: 'Em revisão',
    shortLabel: 'Revisão',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    dotClass: 'bg-amber-400',
    ringClass: 'ring-amber-500/50',
  },
  approved: {
    label: 'Aprovado',
    shortLabel: 'Aprovado',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    dotClass: 'bg-emerald-400',
    ringClass: 'ring-emerald-500/60',
  },
  changes_requested: {
    label: 'Ajuste solicitado',
    shortLabel: 'Ajuste',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    dotClass: 'bg-rose-400',
    ringClass: 'ring-rose-500/60',
  },
};

export const COMMENT_CATEGORY_CONFIG: Record<
  CommentCategory,
  { label: string; colorClass: string; pinBg: string }
> = {
  ux: {
    label: 'Ajuste de UX/UI',
    colorClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    pinBg: 'bg-rose-500',
  },
  business_rule: {
    label: 'Regra de negócio',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    pinBg: 'bg-amber-500',
  },
  question: {
    label: 'Dúvida',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    pinBg: 'bg-sky-500',
  },
  approval: {
    label: 'Validação / OK',
    colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    pinBg: 'bg-emerald-500',
  },
};

export const EDGE_KIND_CONFIG: Record<
  FlowEdgeKind,
  { label: string; stroke: string; labelBg: string; dashed: boolean }
> = {
  primary: {
    label: 'Fluxo principal',
    stroke: '#818cf8',
    labelBg: 'bg-indigo-950/95 border-indigo-500/50 text-indigo-200',
    dashed: false,
  },
  alternative: {
    label: 'Fluxo alternativo',
    stroke: '#38bdf8',
    labelBg: 'bg-sky-950/95 border-sky-500/50 text-sky-200',
    dashed: true,
  },
  error: {
    label: 'Erro / Exceção',
    stroke: '#fb7185',
    labelBg: 'bg-rose-950/95 border-rose-500/50 text-rose-200',
    dashed: true,
  },
};

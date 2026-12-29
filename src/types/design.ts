export type DesignNodeType =
  | 'frame'
  | 'rectangle'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'polygon'
  | 'star'
  | 'vector'
  | 'text'
  | 'image'
  | 'group';

export type DesignTool =
  | 'select'
  | 'hand'
  | 'frame'
  | 'rectangle'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'polygon'
  | 'star'
  | 'pen'
  | 'text'
  | 'image';

export type BooleanOperation = 'union' | 'subtract' | 'intersect' | 'exclude';

export interface VectorPoint {
  x: number;
  y: number;
  handleIn?: { x: number; y: number } | null;
  handleOut?: { x: number; y: number } | null;
}

export interface VectorPathData {
  points: VectorPoint[];
  closed: boolean;
  /** Optional multi-contour SVG path (e.g. boolean result) in origWidth x origHeight space */
  svgPath?: string;
  origWidth?: number;
  origHeight?: number;
  fillRule?: 'nonzero' | 'evenodd';
}

export type AutoLayoutDirection = 'horizontal' | 'vertical';
export type SizingMode = 'fixed' | 'hug' | 'fill';
export type AutoLayoutAlign = 'start' | 'center' | 'end' | 'space-between';
export type AutoLayoutCrossAlign = 'start' | 'center' | 'end' | 'stretch';

export interface AutoLayoutConfig {
  enabled: boolean;
  direction: AutoLayoutDirection;
  gap: number;
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  primaryAxisAlign: AutoLayoutAlign;
  counterAxisAlign: AutoLayoutCrossAlign;
  wrap?: boolean;
}

export type HorizontalConstraint =
  | 'left'
  | 'right'
  | 'left-right'
  | 'center'
  | 'scale';

export type VerticalConstraint =
  | 'top'
  | 'bottom'
  | 'top-bottom'
  | 'center'
  | 'scale';

export interface ConstraintsConfig {
  horizontal: HorizontalConstraint;
  vertical: VerticalConstraint;
}

export type DesignTokenType = 'color' | 'number';

export interface DesignToken {
  id: string;
  name: string;
  type: DesignTokenType;
  value: string | number;
}

export interface NodeTokenBindings {
  fill?: string;
  stroke?: string;
  cornerRadius?: string;
  fontSize?: string;
  gap?: string;
}

export interface NodeShadow {
  enabled: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}

export interface DesignNode {
  id: string;
  type: DesignNodeType;
  name: string;
  parentId: string | null;
  /** Position relative to parent (or world space if parentId === null) */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Rotation in degrees */
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;

  /** Visual styling */
  fill: string;
  stroke: string;
  strokeWidth: number;
  strokeStyle?: 'solid' | 'dashed' | 'dotted';
  cornerRadius: number;
  clipContent?: boolean;
  shadow?: NodeShadow;

  /** Shape-specific */
  sides?: number;
  starPoints?: number;
  starInnerRadius?: number;
  /** Vector / Pen Tool / Boolean path data */
  vector?: VectorPathData;
  booleanOp?: BooleanOperation;

  /** Text-specific */
  text?: string;
  fontSize?: number;
  fontWeight?: number;
  fontFamily?: string;
  textAlign?: 'left' | 'center' | 'right';
  lineHeight?: number;
  letterSpacing?: number;

  /** Image-specific */
  imageDataUrl?: string;
  imageFit?: 'cover' | 'contain' | 'fill';

  /** Auto Layout (for frames) */
  autoLayout?: AutoLayoutConfig;
  /** Resizing behavior on horizontal & vertical axes */
  layoutSizingHorizontal?: SizingMode;
  layoutSizingVertical?: SizingMode;
  /** When true, ignores parent Auto Layout flow and uses Constraints */
  layoutAbsolute?: boolean;
  /** Pinning & scaling behavior when parent Frame is resized */
  constraints?: ConstraintsConfig;

  /** Components, Variants & Instances */
  isComponent?: boolean;
  componentSetId?: string;
  variantName?: string;
  /** On an Instance: ID of the Main Component */
  componentId?: string;
  /** On a child inside an Instance: ID of the corresponding child in the Main Component */
  sourceChildId?: string;
  /** Property names locally overridden on an Instance (or its children) */
  overrides?: string[];

  /** Design Token bindings */
  tokenBindings?: NodeTokenBindings;
}

export interface DesignDocument {
  nodes: Record<string, DesignNode>;
  /** Top-level node IDs in z-order (index 0 = bottom, last = top) */
  rootIds: string[];
  /** Child node IDs per container (frame/group) in z-order */
  childrenById: Record<string, string[]>;
  backgroundColor: string;
  /** Reusable Design Tokens (Color & Number variables) */
  tokens?: DesignToken[];
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SmartGuide {
  orientation: 'vertical' | 'horizontal';
  /** Coordinate along the guide axis (x for vertical, y for horizontal) */
  position: number;
  /** Extent along the perpendicular axis */
  start: number;
  end: number;
  kind: 'edge' | 'center' | 'spacing';
  label?: string;
}

export interface FramePreset {
  id: string;
  category: 'Mobile' | 'Tablet' | 'Desktop' | 'Presentation';
  name: string;
  width: number;
  height: number;
}

export const FRAME_PRESETS: FramePreset[] = [
  { id: 'iphone-16', category: 'Mobile', name: 'iPhone 16', width: 393, height: 852 },
  { id: 'android-compact', category: 'Mobile', name: 'Android', width: 360, height: 800 },
  { id: 'ipad-mini', category: 'Tablet', name: 'iPad Mini', width: 744, height: 1133 },
  { id: 'desktop-1440', category: 'Desktop', name: 'Desktop', width: 1440, height: 900 },
  { id: 'macbook-air', category: 'Desktop', name: 'Laptop', width: 1280, height: 832 },
  { id: 'slide-16-9', category: 'Presentation', name: 'Slide 16:9', width: 1280, height: 720 },
];

export const DEFAULT_SWATCHES = [
  '#ffffff',
  '#f8fafc',
  '#e2e8f0',
  '#94a3b8',
  '#334155',
  '#0f172a',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#ef4444',
  '#f59e0b',
  '#10b981',
  '#06b6d4',
  '#3b82f6',
];

export function createEmptyDesignDocument(): DesignDocument {
  return {
    nodes: {},
    rootIds: [],
    childrenById: {},
    backgroundColor: '#0b0f1a',
    tokens: [],
  };
}

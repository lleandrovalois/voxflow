import polygonClipping from 'polygon-clipping';
import type { MultiPolygon, Polygon, Ring } from 'polygon-clipping';
import {
  BooleanOperation,
  DesignDocument,
  DesignNode,
  VectorPathData,
  VectorPoint,
} from '../types/design';
import {
  addNodeToDoc,
  createDesignNode,
  deleteNodesFromDoc,
  getAbsolutePosition,
  getPolygonPoints,
  getStarPoints,
} from './designHelpers';

const BOOLEAN_SUPPORTED_TYPES = new Set([
  'rectangle',
  'ellipse',
  'polygon',
  'star',
  'vector',
  'frame',
]);

export function canApplyBoolean(
  doc: DesignDocument,
  ids: Iterable<string>
): boolean {
  let count = 0;
  for (const id of ids) {
    const n = doc.nodes[id];
    if (n && BOOLEAN_SUPPORTED_TYPES.has(n.type)) count++;
  }
  return count >= 2;
}

/**
 * Generates an SVG path `d` string from structured cubic Bézier VectorPoints.
 */
export function buildSvgPathFromPoints(
  points: VectorPoint[],
  closed: boolean
): string {
  if (points.length === 0) return '';
  const fmt = (v: number) => Math.round(v * 100) / 100;
  const parts: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];

  const appendSegment = (p0: VectorPoint, p1: VectorPoint) => {
    const hasOut = Boolean(p0.handleOut);
    const hasIn = Boolean(p1.handleIn);
    if (hasOut || hasIn) {
      const c1 = p0.handleOut ?? { x: p0.x, y: p0.y };
      const c2 = p1.handleIn ?? { x: p1.x, y: p1.y };
      parts.push(
        `C ${fmt(c1.x)} ${fmt(c1.y)} ${fmt(c2.x)} ${fmt(c2.y)} ${fmt(p1.x)} ${fmt(p1.y)}`
      );
    } else {
      parts.push(`L ${fmt(p1.x)} ${fmt(p1.y)}`);
    }
  };

  for (let i = 1; i < points.length; i++) {
    appendSegment(points[i - 1], points[i]);
  }

  if (closed && points.length > 1) {
    appendSegment(points[points.length - 1], points[0]);
    parts.push('Z');
  }

  return parts.join(' ');
}

/**
 * Returns the SVG path string and natural viewBox dimensions for any vector DesignNode.
 */
export function getVectorNodeSvgPath(node: DesignNode): {
  d: string;
  viewBoxW: number;
  viewBoxH: number;
  fillRule: 'nonzero' | 'evenodd';
} {
  const v = node.vector;
  if (!v) {
    return {
      d: '',
      viewBoxW: Math.max(1, node.width),
      viewBoxH: Math.max(1, node.height),
      fillRule: 'nonzero',
    };
  }
  const viewBoxW = Math.max(1, v.origWidth ?? node.width);
  const viewBoxH = Math.max(1, v.origHeight ?? node.height);
  const d = v.svgPath ?? buildSvgPathFromPoints(v.points, v.closed);
  return {
    d,
    viewBoxW,
    viewBoxH,
    fillRule: v.fillRule ?? 'nonzero',
  };
}

function evalCubicBezier(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  t: number
): number {
  const mt = 1 - t;
  return (
    mt * mt * mt * p0 +
    3 * mt * mt * t * p1 +
    3 * mt * t * t * p2 +
    t * t * t * p3
  );
}

/**
 * Samples a VectorPathData into a flat list of (x, y) points in local space.
 */
function sampleVectorPoints(points: VectorPoint[], closed: boolean, steps = 16): [number, number][] {
  if (points.length === 0) return [];
  const out: [number, number][] = [];

  const pushSeg = (p0: VectorPoint, p1: VectorPoint) => {
    if (p0.handleOut || p1.handleIn) {
      const c1 = p0.handleOut ?? { x: p0.x, y: p0.y };
      const c2 = p1.handleIn ?? { x: p1.x, y: p1.y };
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        out.push([
          evalCubicBezier(p0.x, c1.x, c2.x, p1.x, t),
          evalCubicBezier(p0.y, c1.y, c2.y, p1.y, t),
        ]);
      }
    } else {
      out.push([p0.x, p0.y]);
    }
  };

  for (let i = 1; i < points.length; i++) {
    pushSeg(points[i - 1], points[i]);
  }
  if (closed && points.length > 1) {
    pushSeg(points[points.length - 1], points[0]);
  } else if (points.length > 0) {
    const last = points[points.length - 1];
    out.push([last.x, last.y]);
  }
  return out;
}

/**
 * Normalizes world-space VectorPoints into a tight local bounding box (0..w, 0..h).
 */
export function normalizeVectorPoints(
  worldPoints: VectorPoint[],
  closed: boolean
): {
  x: number;
  y: number;
  width: number;
  height: number;
  vector: VectorPathData;
} {
  const sampled = sampleVectorPoints(worldPoints, closed, 16);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const [px, py] of sampled) {
    minX = Math.min(minX, px);
    minY = Math.min(minY, py);
    maxX = Math.max(maxX, px);
    maxY = Math.max(maxY, py);
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 100;
    maxY = 100;
  }

  const width = Math.max(4, Math.round(maxX - minX));
  const height = Math.max(4, Math.round(maxY - minY));
  const x = Math.round(minX);
  const y = Math.round(minY);

  const localPoints: VectorPoint[] = worldPoints.map((pt) => ({
    x: pt.x - x,
    y: pt.y - y,
    handleIn: pt.handleIn
      ? { x: pt.handleIn.x - x, y: pt.handleIn.y - y }
      : null,
    handleOut: pt.handleOut
      ? { x: pt.handleOut.x - x, y: pt.handleOut.y - y }
      : null,
  }));

  return {
    x,
    y,
    width,
    height,
    vector: {
      points: localPoints,
      closed,
      origWidth: width,
      origHeight: height,
      fillRule: 'nonzero',
    },
  };
}

/**
 * Applies rotation around node center and translates to world space.
 */
function transformRingToWorld(
  localPts: [number, number][],
  absX: number,
  absY: number,
  width: number,
  height: number,
  rotationDeg: number
): Ring {
  const cx = width / 2;
  const cy = height / 2;
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const ring: Ring = localPts.map(([lx, ly]) => {
    if (!rotationDeg) return [absX + lx, absY + ly];
    const dx = lx - cx;
    const dy = ly - cy;
    return [absX + cx + dx * cos - dy * sin, absY + cy + dx * sin + dy * cos];
  });

  if (ring.length > 0) {
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      ring.push([first[0], first[1]]);
    }
  }
  return ring;
}

/**
 * Parses a simple M/L/Z SVG path string (such as a previous boolean result) back into rings.
 */
function parseSimpleSvgPathToRings(
  d: string,
  scaleX: number,
  scaleY: number
): [number, number][][] {
  const rings: [number, number][][] = [];
  let current: [number, number][] = [];
  const tokens = d.match(/[MLZmlz]|-?\d*\.?\d+/g) ?? [];
  let i = 0;
  let cmd = '';

  while (i < tokens.length) {
    const tok = tokens[i];
    if (/^[MLZmlz]$/.test(tok)) {
      cmd = tok.toUpperCase();
      i++;
      if (cmd === 'Z') {
        if (current.length >= 3) rings.push(current);
        current = [];
      }
      continue;
    }
    if (cmd === 'M' || cmd === 'L') {
      const x = parseFloat(tokens[i]) * scaleX;
      const y = parseFloat(tokens[i + 1]) * scaleY;
      i += 2;
      if (cmd === 'M') {
        if (current.length >= 3) rings.push(current);
        current = [[x, y]];
        cmd = 'L';
      } else {
        current.push([x, y]);
      }
    } else {
      i++;
    }
  }
  if (current.length >= 3) rings.push(current);
  return rings;
}

/**
 * Converts any supported DesignNode into a world-space MultiPolygon for Boolean ops.
 */
function nodeToWorldMultiPolygon(
  doc: DesignDocument,
  node: DesignNode
): MultiPolygon {
  const abs = getAbsolutePosition(doc, node.id);
  const w = Math.max(1, node.width);
  const h = Math.max(1, node.height);

  if (node.type === 'rectangle' || node.type === 'frame') {
    const r = Math.max(0, Math.min(node.cornerRadius, Math.min(w, h) / 2));
    let pts: [number, number][] = [];
    if (r < 0.5) {
      pts = [
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
      ];
    } else {
      const segs = 6;
      const corners: [number, number, number, number][] = [
        [w - r, r, -Math.PI / 2, 0],
        [w - r, h - r, 0, Math.PI / 2],
        [r, h - r, Math.PI / 2, Math.PI],
        [r, r, Math.PI, Math.PI * 1.5],
      ];
      for (const [cx, cy, a0, a1] of corners) {
        for (let s = 0; s <= segs; s++) {
          const a = a0 + ((a1 - a0) * s) / segs;
          pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        }
      }
    }
    return [[transformRingToWorld(pts, abs.x, abs.y, w, h, node.rotation)]];
  }

  if (node.type === 'ellipse') {
    const segs = 48;
    const pts: [number, number][] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i * 2 * Math.PI) / segs;
      pts.push([w / 2 + (w / 2) * Math.cos(a), h / 2 + (h / 2) * Math.sin(a)]);
    }
    return [[transformRingToWorld(pts, abs.x, abs.y, w, h, node.rotation)]];
  }

  if (node.type === 'polygon' || node.type === 'star') {
    const raw =
      node.type === 'polygon'
        ? getPolygonPoints(w, h, node.sides ?? 3)
        : getStarPoints(w, h, node.starPoints ?? 5, node.starInnerRadius ?? 0.42);
    const pts: [number, number][] = raw.map((p) => [p.x, p.y]);
    return [[transformRingToWorld(pts, abs.x, abs.y, w, h, node.rotation)]];
  }

  if (node.type === 'vector' && node.vector) {
    const v = node.vector;
    const sx = w / Math.max(1, v.origWidth ?? w);
    const sy = h / Math.max(1, v.origHeight ?? h);

    if (v.svgPath) {
      const rings = parseSimpleSvgPathToRings(v.svgPath, sx, sy);
      if (rings.length === 0) return [];
      const poly: Polygon = rings.map((r) =>
        transformRingToWorld(r, abs.x, abs.y, w, h, node.rotation)
      );
      return [poly];
    }

    const sampled = sampleVectorPoints(v.points, true, 16).map(
      ([px, py]): [number, number] => [px * sx, py * sy]
    );
    if (sampled.length < 3) return [];
    return [[transformRingToWorld(sampled, abs.x, abs.y, w, h, node.rotation)]];
  }

  return [];
}

/**
 * Executes a Figma Boolean Operation (Union, Subtract, Intersect, Exclude) on selected shapes.
 */
export function applyBooleanOperation(
  doc: DesignDocument,
  selectedIds: string[],
  op: BooleanOperation
): { doc: DesignDocument; createdId: string | null; message: string } {
  // Order selected shapes by paint/z-order (bottom-most is base shape)
  const orderedIds: string[] = [];
  const selSet = new Set(selectedIds);
  const visit = (ids: string[]) => {
    for (const id of ids) {
      if (selSet.has(id) && BOOLEAN_SUPPORTED_TYPES.has(doc.nodes[id]?.type)) {
        orderedIds.push(id);
      }
      const ch = doc.childrenById[id];
      if (ch) visit(ch);
    }
  };
  visit(doc.rootIds);

  if (orderedIds.length < 2) {
    return {
      doc,
      createdId: null,
      message: 'Selecione pelo menos 2 formas para aplicar operação booleana.',
    };
  }

  const polys = orderedIds
    .map((id) => nodeToWorldMultiPolygon(doc, doc.nodes[id]))
    .filter((mp) => mp.length > 0);

  if (polys.length < 2) {
    return {
      doc,
      createdId: null,
      message: 'Formas selecionadas não puderam ser convertidas para operação booleana.',
    };
  }

  let result: MultiPolygon = [];
  try {
    const [first, ...rest] = polys;
    if (op === 'union') {
      result = polygonClipping.union(first, ...rest);
    } else if (op === 'subtract') {
      result = polygonClipping.difference(first, ...rest);
    } else if (op === 'intersect') {
      result = polygonClipping.intersection(first, ...rest);
    } else if (op === 'exclude') {
      result = polygonClipping.xor(first, ...rest);
    }
  } catch {
    return {
      doc,
      createdId: null,
      message: 'Erro ao calcular operação booleana.',
    };
  }

  if (!result || result.length === 0) {
    return {
      doc,
      createdId: null,
      message: 'A operação resultou em uma área vazia.',
    };
  }

  // Compute tight bounding box
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of result) {
    for (const ring of poly) {
      for (const [px, py] of ring) {
        minX = Math.min(minX, px);
        minY = Math.min(minY, py);
        maxX = Math.max(maxX, px);
        maxY = Math.max(maxY, py);
      }
    }
  }

  const width = Math.max(2, Math.round(maxX - minX));
  const height = Math.max(2, Math.round(maxY - minY));
  const fmt = (v: number) => Math.round(v * 100) / 100;

  // Build SVG path relative to (minX, minY)
  const pathParts: string[] = [];
  for (const poly of result) {
    for (const ring of poly) {
      if (ring.length < 3) continue;
      ring.forEach(([px, py], idx) => {
        const lx = fmt(px - minX);
        const ly = fmt(py - minY);
        pathParts.push(idx === 0 ? `M ${lx} ${ly}` : `L ${lx} ${ly}`);
      });
      pathParts.push('Z');
    }
  }

  const baseNode = doc.nodes[orderedIds[0]];
  const parentId = baseNode.parentId;
  const parentAbs = parentId
    ? getAbsolutePosition(doc, parentId)
    : { x: 0, y: 0 };

  const opLabels: Record<BooleanOperation, string> = {
    union: 'União',
    subtract: 'Subtração',
    intersect: 'Interseção',
    exclude: 'Exclusão',
  };

  const created = createDesignNode(doc, 'vector', {
    name: `${opLabels[op]} ${
      Object.values(doc.nodes).filter((n) => n.type === 'vector').length + 1
    }`,
    parentId,
    x: Math.round(minX - parentAbs.x),
    y: Math.round(minY - parentAbs.y),
    width,
    height,
    fill: baseNode.fill === 'transparent' ? '#6366f1' : baseNode.fill,
    stroke: baseNode.stroke,
    strokeWidth: baseNode.strokeWidth,
    strokeStyle: baseNode.strokeStyle,
    opacity: baseNode.opacity,
    shadow: baseNode.shadow ? { ...baseNode.shadow } : undefined,
    booleanOp: op,
    vector: {
      points: [],
      closed: true,
      svgPath: pathParts.join(' '),
      origWidth: width,
      origHeight: height,
      fillRule: 'evenodd',
    },
  });

  let nextDoc = deleteNodesFromDoc(doc, orderedIds);
  nextDoc = addNodeToDoc(nextDoc, created);

  return {
    doc: nextDoc,
    createdId: created.id,
    message: `Operação "${opLabels[op]}" aplicada!`,
  };
}

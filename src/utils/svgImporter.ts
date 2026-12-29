import { DesignDocument, DesignNode, VectorPoint } from '../types/design';
import {
  addNodeToDoc,
  createDesignNode,
  findContainingFrame,
  getAbsolutePosition,
} from './designHelpers';

function parseNum(val: string | null, fallback = 0): number {
  if (!val) return fallback;
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : fallback;
}

function resolveColor(val: string | null, fallback: string): string {
  if (!val) return fallback;
  const trimmed = val.trim();
  if (trimmed === 'none' || trimmed === 'transparent') return 'transparent';
  if (trimmed === 'currentColor') return '#e2e8f0';
  return trimmed;
}

function parseTranslate(transformAttr: string | null): { tx: number; ty: number } {
  if (!transformAttr) return { tx: 0, ty: 0 };
  const m = transformAttr.match(/translate\(\s*([-\d.]+)(?:[\s,]+([-\d.]+))?\s*\)/i);
  if (!m) return { tx: 0, ty: 0 };
  return {
    tx: parseFloat(m[1]) || 0,
    ty: m[2] !== undefined ? parseFloat(m[2]) || 0 : 0,
  };
}

function parsePointsList(pointsAttr: string): VectorPoint[] {
  const nums = (pointsAttr.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  const pts: VectorPoint[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    pts.push({ x: nums[i], y: nums[i + 1], handleIn: null, handleOut: null });
  }
  return pts;
}

/**
 * Parses an SVG string (from a .svg file or pasted from Figma/web) into native DesignNodes
 * wrapped inside a Frame/Group at `targetWorldPoint`.
 */
export function importSvgIntoDocument(
  doc: DesignDocument,
  svgText: string,
  targetWorldPoint: { x: number; y: number },
  nameHint = 'SVG Importado'
): { doc: DesignDocument; createdId: string | null; count: number } {
  const parser = new DOMParser();
  const xml = parser.parseFromString(svgText, 'image/svg+xml');
  const svgEl = xml.querySelector('svg');
  if (!svgEl || xml.querySelector('parsererror')) {
    return { doc, createdId: null, count: 0 };
  }

  // Parse viewBox or width/height
  const vbAttr = svgEl.getAttribute('viewBox');
  let vbX = 0;
  let vbY = 0;
  let vbW = parseNum(svgEl.getAttribute('width'), 200);
  let vbH = parseNum(svgEl.getAttribute('height'), 200);

  if (vbAttr) {
    const parts = vbAttr
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) {
      [vbX, vbY, vbW, vbH] = parts;
    }
  }
  vbW = Math.max(1, vbW);
  vbH = Math.max(1, vbH);

  // Scale tiny icon SVGs (e.g. 24x24) up slightly so they're comfortable to see & manipulate
  const minDisplay = 96;
  const maxDisplay = 480;
  let scale = 1;
  if (Math.max(vbW, vbH) < minDisplay) {
    scale = minDisplay / Math.max(vbW, vbH);
  } else if (Math.max(vbW, vbH) > maxDisplay) {
    scale = maxDisplay / Math.max(vbW, vbH);
  }

  const outW = Math.max(16, Math.round(vbW * scale));
  const outH = Math.max(16, Math.round(vbH * scale));
  const worldX = Math.round(targetWorldPoint.x - outW / 2);
  const worldY = Math.round(targetWorldPoint.y - outH / 2);

  const parentFrame = findContainingFrame(doc, {
    x: worldX + outW / 2,
    y: worldY + outH / 2,
  });
  const parentAbs = parentFrame
    ? getAbsolutePosition(doc, parentFrame.id)
    : { x: 0, y: 0 };

  const container = createDesignNode(doc, 'group', {
    name: nameHint.replace(/\.svg$/i, '') || 'SVG Importado',
    parentId: parentFrame?.id ?? null,
    x: worldX - parentAbs.x,
    y: worldY - parentAbs.y,
    width: outW,
    height: outH,
  });

  let nextDoc = addNodeToDoc(doc, container);
  let count = 0;

  const walk = (
    el: Element,
    inheritedFill: string,
    inheritedStroke: string,
    inheritedStrokeW: number,
    txAcc: number,
    tyAcc: number
  ) => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'defs' || tag === 'style' || tag === 'title' || tag === 'desc') {
      return;
    }

    const { tx, ty } = parseTranslate(el.getAttribute('transform'));
    const curTx = txAcc + tx;
    const curTy = tyAcc + ty;

    const fill = resolveColor(el.getAttribute('fill'), inheritedFill);
    const stroke = resolveColor(el.getAttribute('stroke'), inheritedStroke);
    const strokeW =
      el.getAttribute('stroke-width') !== null
        ? parseNum(el.getAttribute('stroke-width'), inheritedStrokeW)
        : inheritedStrokeW;
    const opacity = parseNum(el.getAttribute('opacity'), 1);

    const sx = (v: number) => (v + curTx - vbX) * scale;
    const sy = (v: number) => (v + curTy - vbY) * scale;

    if (tag === 'g' || tag === 'svg') {
      Array.from(el.children).forEach((child) =>
        walk(child, fill, stroke, strokeW, curTx, curTy)
      );
      return;
    }

    let created: DesignNode | null = null;

    if (tag === 'rect') {
      const rx = parseNum(el.getAttribute('rx') ?? el.getAttribute('ry'), 0) * scale;
      created = createDesignNode(nextDoc, 'rectangle', {
        parentId: container.id,
        x: Math.round(sx(parseNum(el.getAttribute('x'), 0))),
        y: Math.round(sy(parseNum(el.getAttribute('y'), 0))),
        width: Math.max(2, Math.round(parseNum(el.getAttribute('width'), 20) * scale)),
        height: Math.max(2, Math.round(parseNum(el.getAttribute('height'), 20) * scale)),
        cornerRadius: Math.round(rx),
        fill,
        stroke,
        strokeWidth: stroke !== 'transparent' ? Math.max(1, strokeW * scale) : 0,
        opacity,
      });
    } else if (tag === 'circle') {
      const cx = parseNum(el.getAttribute('cx'), 0);
      const cy = parseNum(el.getAttribute('cy'), 0);
      const r = parseNum(el.getAttribute('r'), 10);
      created = createDesignNode(nextDoc, 'ellipse', {
        parentId: container.id,
        x: Math.round(sx(cx - r)),
        y: Math.round(sy(cy - r)),
        width: Math.max(2, Math.round(r * 2 * scale)),
        height: Math.max(2, Math.round(r * 2 * scale)),
        fill,
        stroke,
        strokeWidth: stroke !== 'transparent' ? Math.max(1, strokeW * scale) : 0,
        opacity,
      });
    } else if (tag === 'ellipse') {
      const cx = parseNum(el.getAttribute('cx'), 0);
      const cy = parseNum(el.getAttribute('cy'), 0);
      const rx = parseNum(el.getAttribute('rx'), 10);
      const ry = parseNum(el.getAttribute('ry'), 10);
      created = createDesignNode(nextDoc, 'ellipse', {
        parentId: container.id,
        x: Math.round(sx(cx - rx)),
        y: Math.round(sy(cy - ry)),
        width: Math.max(2, Math.round(rx * 2 * scale)),
        height: Math.max(2, Math.round(ry * 2 * scale)),
        fill,
        stroke,
        strokeWidth: stroke !== 'transparent' ? Math.max(1, strokeW * scale) : 0,
        opacity,
      });
    } else if (tag === 'line') {
      const x1 = sx(parseNum(el.getAttribute('x1'), 0));
      const y1 = sy(parseNum(el.getAttribute('y1'), 0));
      const x2 = sx(parseNum(el.getAttribute('x2'), 20));
      const y2 = sy(parseNum(el.getAttribute('y2'), 0));
      const minX = Math.min(x1, x2);
      const minY = Math.min(y1, y2);
      const w = Math.max(4, Math.abs(x2 - x1));
      const h = Math.max(4, Math.abs(y2 - y1));
      created = createDesignNode(nextDoc, 'vector', {
        parentId: container.id,
        x: Math.round(minX),
        y: Math.round(minY),
        width: Math.round(w),
        height: Math.round(h),
        fill: 'transparent',
        stroke: stroke !== 'transparent' ? stroke : '#e2e8f0',
        strokeWidth: Math.max(1.5, strokeW * scale),
        opacity,
        vector: {
          points: [
            { x: x1 - minX, y: y1 - minY, handleIn: null, handleOut: null },
            { x: x2 - minX, y: y2 - minY, handleIn: null, handleOut: null },
          ],
          closed: false,
          origWidth: Math.round(w),
          origHeight: Math.round(h),
          fillRule: 'nonzero',
        },
      });
    } else if (tag === 'polygon' || tag === 'polyline') {
      const rawPts = parsePointsList(el.getAttribute('points') ?? '');
      if (rawPts.length >= 2) {
        const scaledPts = rawPts.map((p) => ({
          ...p,
          x: sx(p.x),
          y: sy(p.y),
        }));
        const minX = Math.min(...scaledPts.map((p) => p.x));
        const minY = Math.min(...scaledPts.map((p) => p.y));
        const maxX = Math.max(...scaledPts.map((p) => p.x));
        const maxY = Math.max(...scaledPts.map((p) => p.y));
        const w = Math.max(4, Math.round(maxX - minX));
        const h = Math.max(4, Math.round(maxY - minY));
        created = createDesignNode(nextDoc, 'vector', {
          parentId: container.id,
          x: Math.round(minX),
          y: Math.round(minY),
          width: w,
          height: h,
          fill: tag === 'polyline' ? 'transparent' : fill,
          stroke,
          strokeWidth: stroke !== 'transparent' ? Math.max(1.5, strokeW * scale) : 0,
          opacity,
          vector: {
            points: scaledPts.map((p) => ({
              ...p,
              x: p.x - minX,
              y: p.y - minY,
            })),
            closed: tag === 'polygon',
            origWidth: w,
            origHeight: h,
            fillRule: 'nonzero',
          },
        });
      }
    } else if (tag === 'path') {
      const d = el.getAttribute('d');
      if (d && d.trim()) {
        const fillRule =
          el.getAttribute('fill-rule') === 'evenodd' ? 'evenodd' : 'nonzero';
        created = createDesignNode(nextDoc, 'vector', {
          parentId: container.id,
          x: Math.round((curTx - vbX) * scale),
          y: Math.round((curTy - vbY) * scale),
          width: outW,
          height: outH,
          fill,
          stroke,
          strokeWidth: stroke !== 'transparent' ? Math.max(1.5, strokeW * scale) : 0,
          opacity,
          vector: {
            points: [],
            closed: /z\s*$/i.test(d.trim()),
            svgPath: d.trim(),
            origWidth: vbW,
            origHeight: vbH,
            fillRule,
          },
        });
      }
    } else if (tag === 'text') {
      const content = (el.textContent ?? '').trim();
      if (content) {
        const fontSize = Math.max(10, Math.round(parseNum(el.getAttribute('font-size'), 16) * scale));
        created = createDesignNode(nextDoc, 'text', {
          parentId: container.id,
          x: Math.round(sx(parseNum(el.getAttribute('x'), 0))),
          y: Math.round(sy(parseNum(el.getAttribute('y'), fontSize)) - fontSize),
          width: Math.max(80, Math.round(content.length * fontSize * 0.65)),
          height: Math.round(fontSize * 1.4),
          text: content,
          fontSize,
          fill: fill === 'transparent' ? '#0f172a' : fill,
          opacity,
        });
      }
    }

    if (created) {
      nextDoc = addNodeToDoc(nextDoc, created);
      count++;
    }
  };

  const rootFill = resolveColor(svgEl.getAttribute('fill'), '#6366f1');
  const rootStroke = resolveColor(svgEl.getAttribute('stroke'), 'transparent');
  const rootStrokeW = parseNum(svgEl.getAttribute('stroke-width'), 1.5);

  walk(svgEl, rootFill, rootStroke, rootStrokeW, 0, 0);

  if (count === 0) {
    return { doc, createdId: null, count: 0 };
  }

  return { doc: nextDoc, createdId: container.id, count };
}

import { jsPDF } from 'jspdf';
import { DesignDocument, DesignNode } from '../types/design';
import {
  getAbsoluteBounds,
  getPolygonPoints,
  getSelectionBounds,
  getStarPoints,
} from './designHelpers';
import { getVectorNodeSvgPath } from './vectorEngine';

export type ExportFormat = 'png' | 'svg' | 'pdf';
export type ExportScale = 1 | 2 | 3;

function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/gi, '-')
      .replace(/(^-|-$)/g, '') || 'voxflow-export'
  );
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Filter selected IDs to only top-most selected nodes (excluding descendants of other selected nodes).
 */
function getTopSelectedIds(doc: DesignDocument, ids: string[]): string[] {
  const idSet = new Set(ids);
  return ids.filter((id) => {
    if (!doc.nodes[id]) return false;
    let cur = doc.nodes[id].parentId;
    while (cur) {
      if (idSet.has(cur)) return false;
      cur = doc.nodes[cur]?.parentId ?? null;
    }
    return true;
  });
}

function strokeDashAttr(node: DesignNode): string {
  if (node.strokeStyle === 'dashed') {
    return ` stroke-dasharray="${Math.max(6, node.strokeWidth * 3)} ${Math.max(4, node.strokeWidth * 2)}"`;
  }
  if (node.strokeStyle === 'dotted') {
    return ` stroke-dasharray="${node.strokeWidth} ${node.strokeWidth * 2}"`;
  }
  return '';
}

/**
 * Serializes selected node(s) into a standalone vector SVG string.
 */
export function buildSelectionSvg(
  doc: DesignDocument,
  selectedIds: string[]
): { svg: string; width: number; height: number; baseName: string } | null {
  const topIds = getTopSelectedIds(doc, selectedIds);
  if (topIds.length === 0) return null;

  const bounds = getSelectionBounds(doc, topIds);
  if (!bounds) return null;

  const width = Math.max(1, Math.round(bounds.width));
  const height = Math.max(1, Math.round(bounds.height));
  const baseName =
    topIds.length === 1 ? doc.nodes[topIds[0]].name : 'selecao-voxflow';

  const defs: string[] = [];
  let defCounter = 0;

  const renderNodeSvg = (
    nodeId: string,
    offsetX: number,
    offsetY: number
  ): string => {
    const node = doc.nodes[nodeId];
    if (!node || !node.visible) return '';

    const x = Math.round((offsetX + node.x) * 100) / 100;
    const y = Math.round((offsetY + node.y) * 100) / 100;
    const w = Math.max(1, node.width);
    const h = Math.max(1, node.height);

    const hasFill = node.fill && node.fill !== 'transparent';
    const hasStroke =
      node.stroke && node.stroke !== 'transparent' && node.strokeWidth > 0;
    const fillAttr = hasFill ? ` fill="${escapeXml(node.fill)}"` : ' fill="none"';
    const strokeAttr = hasStroke
      ? ` stroke="${escapeXml(node.stroke)}" stroke-width="${node.strokeWidth}"${strokeDashAttr(node)}`
      : '';
    const opacityAttr =
      node.opacity < 1 ? ` opacity="${Math.round(node.opacity * 100) / 100}"` : '';

    let filterAttr = '';
    if (node.shadow?.enabled) {
      const fid = `sh_${++defCounter}`;
      defs.push(
        `<filter id="${fid}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="${node.shadow.x}" dy="${node.shadow.y}" stdDeviation="${node.shadow.blur / 2}" flood-color="${escapeXml(node.shadow.color)}"/></filter>`
      );
      filterAttr = ` filter="url(#${fid})"`;
    }

    const transforms: string[] = [`translate(${x} ${y})`];
    if (node.rotation) {
      transforms.push(`rotate(${node.rotation} ${w / 2} ${h / 2})`);
    }
    const groupOpen = `<g transform="${transforms.join(' ')}"${opacityAttr}${filterAttr}>`;

    let body = '';

    if (node.type === 'frame' || node.type === 'rectangle') {
      const rx = Math.max(0, Math.min(node.cornerRadius, Math.min(w, h) / 2));
      if (hasFill || hasStroke) {
        body += `<rect x="0" y="0" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''}${fillAttr}${strokeAttr}/>`;
      }
    } else if (node.type === 'ellipse') {
      body += `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}"${fillAttr}${strokeAttr}/>`;
    } else if (node.type === 'polygon' || node.type === 'star') {
      const pts =
        node.type === 'polygon'
          ? getPolygonPoints(w, h, node.sides ?? 3)
          : getStarPoints(
              w,
              h,
              node.starPoints ?? 5,
              node.starInnerRadius ?? 0.42
            );
      const ptsStr = pts
        .map((p) => `${Math.round(p.x * 100) / 100},${Math.round(p.y * 100) / 100}`)
        .join(' ');
      body += `<polygon points="${ptsStr}"${fillAttr}${strokeAttr}/>`;
    } else if (node.type === 'line' || node.type === 'arrow') {
      const strokeColor =
        node.stroke && node.stroke !== 'transparent' ? node.stroke : '#e2e8f0';
      const sw = Math.max(1, node.strokeWidth || 2);
      const midY = h / 2;
      body += `<line x1="0" y1="${midY}" x2="${w}" y2="${midY}" stroke="${escapeXml(strokeColor)}" stroke-width="${sw}" stroke-linecap="round"${strokeDashAttr(node)}/>`;
      if (node.type === 'arrow') {
        const headLen = Math.max(10, sw * 4);
        body += `<polyline points="${w - headLen},${midY - headLen * 0.55} ${w},${midY} ${w - headLen},${midY + headLen * 0.55}" fill="none" stroke="${escapeXml(strokeColor)}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
    } else if (node.type === 'vector') {
      const { d, viewBoxW, viewBoxH, fillRule } = getVectorNodeSvgPath(node);
      if (d) {
        const sx = w / Math.max(1, viewBoxW);
        const sy = h / Math.max(1, viewBoxH);
        body += `<g transform="scale(${sx} ${sy})"><path d="${escapeXml(d)}" fill-rule="${fillRule}"${fillAttr}${strokeAttr} stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></g>`;
      }
    } else if (node.type === 'text') {
      const fontSize = node.fontSize ?? 16;
      const fontWeight = node.fontWeight ?? 400;
      const fontFamily = node.fontFamily ?? 'Inter, system-ui, sans-serif';
      const lineH = fontSize * (node.lineHeight ?? 1.3);
      const align = node.textAlign ?? 'left';
      const anchor =
        align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
      const tx = align === 'center' ? w / 2 : align === 'right' ? w : 0;
      const textFill = node.fill === 'transparent' ? '#0f172a' : node.fill;
      const lines = (node.text ?? '').split('\n');
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${tx}" dy="${idx === 0 ? fontSize * 0.85 : lineH}">${escapeXml(line || ' ')}</tspan>`
        )
        .join('');
      body += `<text x="${tx}" y="0" fill="${escapeXml(textFill)}" font-family="${escapeXml(fontFamily)}" font-size="${fontSize}" font-weight="${fontWeight}" text-anchor="${anchor}">${tspans}</text>`;
    } else if (node.type === 'image' && node.imageDataUrl) {
      const cid = `imgclip_${++defCounter}`;
      const rx = Math.max(0, Math.min(node.cornerRadius, Math.min(w, h) / 2));
      defs.push(
        `<clipPath id="${cid}"><rect x="0" y="0" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''}/></clipPath>`
      );
      const par =
        node.imageFit === 'fill'
          ? 'none'
          : node.imageFit === 'contain'
          ? 'xMidYMid meet'
          : 'xMidYMid slice';
      body += `<image href="${escapeXml(node.imageDataUrl)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="${par}" clip-path="url(#${cid})"/>`;
      if (hasStroke) {
        body += `<rect x="0" y="0" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''} fill="none"${strokeAttr}/>`;
      }
    }

    // Children
    const children = doc.childrenById[nodeId] ?? [];
    if (children.length > 0) {
      const childrenSvg = children
        .map((cid) => renderNodeSvg(cid, 0, 0))
        .join('');
      if (node.type === 'frame' && node.clipContent) {
        const cid = `clip_${++defCounter}`;
        const rx = Math.max(0, Math.min(node.cornerRadius, Math.min(w, h) / 2));
        defs.push(
          `<clipPath id="${cid}"><rect x="0" y="0" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''}/></clipPath>`
        );
        body += `<g clip-path="url(#${cid})">${childrenSvg}</g>`;
      } else {
        body += childrenSvg;
      }
    }

    return `${groupOpen}${body}</g>`;
  };

  const content = topIds
    .map((id) => {
      const abs = getAbsoluteBounds(doc, id);
      const node = doc.nodes[id];
      return renderNodeSvg(id, abs.x - bounds.x - node.x, abs.y - bounds.y - node.y);
    })
    .join('\n  ');

  const defsBlock = defs.length > 0 ? `<defs>\n    ${defs.join('\n    ')}\n  </defs>\n  ` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n  ${defsBlock}${content}\n</svg>`;

  return { svg, width, height, baseName };
}

/**
 * Renders the standalone SVG of any selection onto a high-DPI HTML5 Canvas at the requested scale.
 */
function renderSvgToPngDataUrl(
  svg: string,
  width: number,
  height: number,
  scale: ExportScale
): Promise<string> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context unavailable');
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Falha ao rasterizar SVG para PNG.'));
    };
    img.src = url;
  });
}

/**
 * Exports the current selection as PNG (1x/2x/3x), SVG, or PDF.
 */
export async function exportSelection(
  doc: DesignDocument,
  selectedIds: string[],
  format: ExportFormat,
  scale: ExportScale = 2
): Promise<string> {
  const built = buildSelectionSvg(doc, selectedIds);
  if (!built) {
    throw new Error('Selecione ao menos um elemento ou Frame para exportar.');
  }

  const safe = sanitizeFilename(built.baseName);

  if (format === 'svg') {
    const blob = new Blob([built.svg], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `${safe}.svg`);
    return `${safe}.svg`;
  }

  if (format === 'png') {
    const dataUrl = await renderSvgToPngDataUrl(
      built.svg,
      built.width,
      built.height,
      scale
    );
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const filename = `${safe}@${scale}x.png`;
    triggerDownload(blob, filename);
    return filename;
  }

  // PDF export via jsPDF sized to exact selection dimensions
  const dataUrl = await renderSvgToPngDataUrl(
    built.svg,
    built.width,
    built.height,
    2
  );
  const orientation = built.width >= built.height ? 'l' : 'p';
  const pdf = new jsPDF({
    orientation,
    unit: 'px',
    format: [built.width, built.height],
    hotfixes: ['px_scaling'],
  });
  pdf.addImage(dataUrl, 'PNG', 0, 0, built.width, built.height);
  const filename = `${safe}.pdf`;
  pdf.save(filename);
  return filename;
}

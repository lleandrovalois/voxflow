import { jsPDF } from 'jspdf';
import {
  COMMENT_CATEGORY_CONFIG,
  CompanyInfo,
  EDGE_KIND_CONFIG,
  FlowEdgeKind,
  HomologationStatus,
  ProtoProject,
  ScreenNode,
  STATUS_CONFIG,
} from '../types/project';
import { hasCompanyData } from '../storage/db';
import {
  CARD_WIDTH,
  computeAllEdgeGeometries,
  getScreenCardHeight,
} from './layout';

export interface PdfExportOptions {
  orientation: 'landscape' | 'portrait';
  includeCover: boolean;
  includeFlowMap: boolean;
  largeFlowMapPage: boolean;
  showHotspotsOnPrints: boolean;
  showCommentPinsOnPrints: boolean;
  includeCompanyBranding: boolean;
}

export const DEFAULT_PDF_OPTIONS: PdfExportOptions = {
  orientation: 'landscape',
  includeCover: true,
  includeFlowMap: true,
  largeFlowMapPage: true,
  showHotspotsOnPrints: true,
  showCommentPinsOnPrints: true,
  includeCompanyBranding: true,
};

interface RasterizedImage {
  dataUrl: string;
  width: number;
  height: number;
  alias: string;
}

type RGB = [number, number, number];

const STATUS_RGB: Record<
  HomologationStatus,
  { bg: RGB; text: RGB; border: RGB; dot: RGB }
> = {
  approved: {
    bg: [220, 252, 231],
    text: [21, 128, 61],
    border: [134, 239, 172],
    dot: [16, 185, 129],
  },
  in_review: {
    bg: [254, 243, 199],
    text: [180, 83, 9],
    border: [252, 211, 77],
    dot: [245, 158, 11],
  },
  changes_requested: {
    bg: [255, 228, 230],
    text: [190, 18, 60],
    border: [253, 164, 175],
    dot: [244, 63, 94],
  },
  pending: {
    bg: [241, 245, 249],
    text: [71, 85, 105],
    border: [203, 213, 225],
    dot: [148, 163, 184],
  },
};

const EDGE_RGB: Record<FlowEdgeKind, RGB> = {
  primary: [79, 70, 229],
  alternative: [2, 132, 199],
  error: [225, 29, 72],
};

const COMMENT_PIN_RGB: Record<string, RGB> = {
  ux: [225, 29, 72],
  business_rule: [217, 119, 6],
  question: [2, 132, 199],
  approval: [5, 150, 105],
};

/**
 * Replaces characters outside Latin-1 (like unicode arrows or emojis)
 * while preserving all Brazilian Portuguese accented characters.
 */
function safePdfText(input: string): string {
  return (input || '')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/•/g, '-')
    .replace(/·/g, '-')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
}

function parseHexColor(hex?: string, fallback: RGB = [79, 70, 229]): RGB {
  if (!hex) return fallback;
  const cleaned = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return fallback;
  return [
    parseInt(cleaned.slice(0, 2), 16),
    parseInt(cleaned.slice(2, 4), 16),
    parseInt(cleaned.slice(4, 6), 16),
  ];
}

/**
 * Rasterizes the company logo to PNG preserving transparency so it renders cleanly
 * inside white badges or light slide headers in jsPDF.
 */
async function rasterizeLogo(
  logoDataUrl?: string
): Promise<RasterizedImage | null> {
  if (!logoDataUrl) return null;
  try {
    const img = await loadImage(logoDataUrl);
    const natW = img.naturalWidth || 400;
    const natH = img.naturalHeight || 200;
    const maxDim = 800;
    const isSvg = logoDataUrl.startsWith('data:image/svg+xml');
    const scale = isSvg
      ? Math.min(2, maxDim / Math.max(natW, natH))
      : Math.min(1, maxDim / Math.max(natW, natH));
    const width = Math.max(1, Math.round(natW * scale));
    const height = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width,
      height,
      alias: 'company_logo',
    };
  } catch {
    return null;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao carregar imagem para PDF.'));
    img.src = src;
  });
}

/**
 * Rasterizes any screenshot (including SVG mockups or WebP) at crisp high resolution
 * (up to 2400px) so zooming deep inside the PDF keeps screenshots razor-sharp.
 */
async function rasterizeImage(
  screen: ScreenNode
): Promise<RasterizedImage> {
  const img = await loadImage(screen.imageDataUrl);
  const natW = img.naturalWidth || screen.imageWidth || 960;
  const natH = img.naturalHeight || screen.imageHeight || 600;
  const isSvg = screen.imageDataUrl.startsWith('data:image/svg+xml');
  const maxDim = 2400;
  // Render SVGs at 2x scale so vector UI prints stay crisp at high zoom
  const targetScale = isSvg
    ? Math.min(2, maxDim / Math.max(natW, natH))
    : Math.min(1, maxDim / Math.max(natW, natH));
  const width = Math.max(1, Math.round(natW * targetScale));
  const height = Math.max(1, Math.round(natH * targetScale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width,
    height,
    alias: `scr_img_${screen.id}`,
  };
}

/**
 * Draws the entire Visual Flow Map directly using NATIVE PDF VECTORS
 * (bezier curves, arrowheads, card shapes, text) + full-resolution embedded screenshots.
 * Because nothing is flattened to a low-res bitmap, zooming 400%-1600% in any PDF
 * viewer remains 100% razor-sharp and completely legible!
 */
function drawVectorFlowMap(
  doc: jsPDF,
  project: ProtoProject,
  rasterMap: Map<string, RasterizedImage>,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
) {
  // Subtle clean container background
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(boxX, boxY, boxW, boxH, 2.5, 2.5, 'FD');

  if (project.screens.length === 0) return;

  // Compute smart non-overlapping edge geometries first so bounds encompass every lane & label
  const geomMap = computeAllEdgeGeometries(project.screens, project.edges);

  // Compute world bounds including all screen cards AND routed edge arches/labels
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  project.screens.forEach((s) => {
    const h = getScreenCardHeight(s);
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x + CARD_WIDTH);
    maxY = Math.max(maxY, s.y + h);
  });

  geomMap.forEach((g) => {
    g.points.forEach((pt) => {
      minX = Math.min(minX, pt.x - 16);
      maxX = Math.max(maxX, pt.x + 16);
      minY = Math.min(minY, pt.y - 16);
      maxY = Math.max(maxY, pt.y + 16);
    });
    minX = Math.min(minX, g.labelX - 95);
    maxX = Math.max(maxX, g.labelX + 95);
    minY = Math.min(minY, g.labelY - 22);
    maxY = Math.max(maxY, g.labelY + 22);
  });

  const worldPadX = 36;
  const worldPadY = 36;
  const contentW = Math.max(300, maxX - minX + worldPadX * 2);
  const contentH = Math.max(240, maxY - minY + worldPadY * 2);

  const innerPad = 6;
  const scale = Math.min(
    (boxW - innerPad * 2) / contentW,
    (boxH - innerPad * 2) / contentH
  );

  const originX =
    boxX + (boxW - contentW * scale) / 2 - (minX - worldPadX) * scale;
  const originY =
    boxY + (boxH - contentH * scale) / 2 - (minY - worldPadY) * scale;

  const tx = (wx: number) => originX + wx * scale;
  const ty = (wy: number) => originY + wy * scale;
  const ts = (len: number) => len * scale;

  // 1. Draw Vector Bezier Edges & Arrowheads (with white casing bridge for crisp crossings)
  const labelDraws: {
    x: number;
    y: number;
    midX: number;
    midY: number;
    text: string;
    rgb: RGB;
  }[] = [];

  const traceOrthogonalPath = (pts: { x: number; y: number }[], cornerR: number) => {
    if (pts.length < 2) return;
    doc.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 2) {
      doc.lineTo(pts[1].x, pts[1].y);
      return;
    }
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const next = pts[i + 1];
      const v1x = curr.x - prev.x;
      const v1y = curr.y - prev.y;
      const v2x = next.x - curr.x;
      const v2y = next.y - curr.y;
      const len1 = Math.hypot(v1x, v1y);
      const len2 = Math.hypot(v2x, v2y);
      if (len1 < 0.1 || len2 < 0.1) {
        doc.lineTo(curr.x, curr.y);
        continue;
      }
      const r = Math.min(cornerR, len1 / 2, len2 / 2);
      const p1x = curr.x - (v1x / len1) * r;
      const p1y = curr.y - (v1y / len1) * r;
      const p2x = curr.x + (v2x / len2) * r;
      const p2y = curr.y + (v2y / len2) * r;
      doc.lineTo(p1x, p1y);
      // Quadratic bezier corner promoted exactly to cubic bezier
      const cp1x = p1x + (2 / 3) * (curr.x - p1x);
      const cp1y = p1y + (2 / 3) * (curr.y - p1y);
      const cp2x = p2x + (2 / 3) * (curr.x - p2x);
      const cp2y = p2y + (2 / 3) * (curr.y - p2y);
      doc.curveTo(cp1x, cp1y, cp2x, cp2y, p2x, p2y);
    }
    const last = pts[pts.length - 1];
    doc.lineTo(last.x, last.y);
  };

  project.edges.forEach((edge) => {
    const geom = geomMap.get(edge.id);
    if (!geom || geom.points.length < 2) return;

    const cfg = EDGE_KIND_CONFIG[edge.kind];
    const rgb = EDGE_RGB[edge.kind];
    const pdfPts = geom.points.map((p) => ({ x: tx(p.x), y: ty(p.y) }));
    const sx = pdfPts[0].x;
    const sy = pdfPts[0].y;
    const ex = pdfPts[pdfPts.length - 1].x;
    const ey = pdfPts[pdfPts.length - 1].y;
    const prevPt = pdfPts[pdfPts.length - 2];

    const baseLineW = Math.max(0.35, Math.min(0.85, ts(2.5)));
    const cornerR = Math.max(0.6, Math.min(2.6, ts(10)));

    // Subtle white halo bridge behind each orthogonal line so crossings stay crisp
    doc.setLineDashPattern([], 0);
    doc.setDrawColor(248, 250, 252);
    doc.setLineWidth(baseLineW + 0.7);
    traceOrthogonalPath(pdfPts, cornerR);
    doc.stroke();

    doc.setDrawColor(...rgb);
    doc.setLineWidth(baseLineW);
    if (cfg.dashed) {
      const d1 = Math.max(1.2, ts(7));
      const d2 = Math.max(0.9, ts(5));
      doc.setLineDashPattern([d1, d2], 0);
    } else {
      doc.setLineDashPattern([], 0);
    }

    traceOrthogonalPath(pdfPts, cornerR);
    doc.stroke();
    doc.setLineDashPattern([], 0);

    // Small origin port dot
    doc.setFillColor(...rgb);
    doc.circle(sx, sy, Math.max(0.55, Math.min(1.2, ts(3.2))), 'F');

    // Exact end direction from the final straight segment
    const dx = ex - prevPt.x;
    const dy = ey - prevPt.y;
    const angle = Math.atan2(dy, dx);
    const headLen = Math.max(1.6, Math.min(3.4, ts(10.5)));
    const headAngle = Math.PI / 6.5;

    const ax1 = ex - headLen * Math.cos(angle - headAngle);
    const ay1 = ey - headLen * Math.sin(angle - headAngle);
    const ax2 = ex - headLen * Math.cos(angle + headAngle);
    const ay2 = ey - headLen * Math.sin(angle + headAngle);

    doc.setFillColor(...rgb);
    doc.triangle(ex, ey, ax1, ay1, ax2, ay2, 'F');

    if (edge.label) {
      labelDraws.push({
        x: tx(geom.labelX),
        y: ty(geom.labelY),
        midX: tx(geom.midX),
        midY: ty(geom.midY),
        text: edge.label,
        rgb,
      });
    }
  });

  // 2. Draw Vector Screen Cards + Full-Resolution Screenshots
  project.screens.forEach((screen) => {
    const cardW = ts(CARD_WIDTH);
    const cardH = ts(getScreenCardHeight(screen));
    const cx = tx(screen.x);
    const cy = ty(screen.y);
    const radius = Math.max(1, Math.min(3, ts(12)));
    const statusStyle = STATUS_RGB[screen.status];

    // Soft subtle drop border
    doc.setFillColor(226, 232, 240);
    doc.roundedRect(cx + 0.4, cy + 0.5, cardW, cardH, radius, radius, 'F');

    // Card surface
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(
      ...(screen.isStart ? ([79, 70, 229] as RGB) : ([203, 213, 225] as RGB))
    );
    doc.setLineWidth(screen.isStart ? 0.55 : 0.3);
    doc.roundedRect(cx, cy, cardW, cardH, radius, radius, 'FD');

    const headerH = ts(40);
    const footerH = ts(36);
    const padX = ts(10);

    // Status dot
    const dotR = Math.max(0.7, Math.min(1.6, ts(4.8)));
    doc.setFillColor(...statusStyle.dot);
    doc.circle(cx + padX + dotR, cy + headerH * 0.52, dotR, 'F');

    // Card Title (pure vector text - sharp at any zoom!)
    const titleFontPt = Math.max(4.5, Math.min(10.5, ts(12) * 2.5));
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(titleFontPt);
    doc.setTextColor(15, 23, 42);
    const titleX = cx + padX + dotR * 2 + ts(6);
    const maxTitleW = Math.max(4, cardW - (titleX - cx) - padX);
    let title = safePdfText(screen.title);
    while (doc.getTextWidth(title) > maxTitleW && title.length > 4) {
      title = title.slice(0, -2) + '..';
    }
    doc.text(title, titleX, cy + headerH * 0.62);

    // Screenshot area
    const previewX = cx + padX;
    const previewY = cy + headerH;
    const previewW = cardW - padX * 2;
    const previewH = Math.max(4, cardH - headerH - footerH);

    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.roundedRect(
      previewX,
      previewY,
      previewW,
      previewH,
      Math.max(0.6, radius * 0.6),
      Math.max(0.6, radius * 0.6),
      'FD'
    );

    const raster = rasterMap.get(screen.id);
    if (raster) {
      const imgScale = Math.min(
        (previewW - 0.6) / raster.width,
        (previewH - 0.6) / raster.height
      );
      const dw = raster.width * imgScale;
      const dh = raster.height * imgScale;
      const dx = previewX + (previewW - dw) / 2;
      const dy = previewY + (previewH - dh) / 2;
      doc.addImage(
        raster.dataUrl,
        'PNG',
        dx,
        dy,
        dw,
        dh,
        raster.alias,
        'FAST'
      );
    }

    // Footer status & counts (pure vector text)
    const footerFontPt = Math.max(3.8, Math.min(8.5, ts(9.5) * 2.4));
    const footerBaseline = cy + cardH - footerH * 0.34;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(footerFontPt);
    doc.setTextColor(...statusStyle.text);
    doc.text(
      safePdfText(STATUS_CONFIG[screen.status].shortLabel),
      cx + padX,
      footerBaseline
    );

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    const metaText = `${screen.hotspots.length} hs | ${screen.comments.length} pins`;
    doc.text(metaText, cx + cardW - padX, footerBaseline, { align: 'right' });
  });

  // 3. Draw Vector Edge Label Pills on top
  labelDraws.forEach((lbl) => {
    // Draw subtle tether line if anti-collision nudged label away from curve
    if (Math.hypot(lbl.x - lbl.midX, lbl.y - lbl.midY) > 3.5) {
      doc.setDrawColor(...lbl.rgb);
      doc.setLineWidth(0.22);
      doc.setLineDashPattern([0.8, 0.8], 0);
      doc.line(lbl.midX, lbl.midY, lbl.x, lbl.y);
      doc.setLineDashPattern([], 0);
    }

    const fontPt = Math.max(4.2, Math.min(8.5, ts(10) * 2.3));
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fontPt);
    const text = safePdfText(
      lbl.text.length > 28 ? lbl.text.slice(0, 26) + '..' : lbl.text
    );
    const tw = doc.getTextWidth(text);
    const padH = Math.max(1.2, ts(6));
    const pillW = tw + padH * 2;
    const pillH = Math.max(2.6, fontPt * 0.56 + 1.2);
    const px = lbl.x - pillW / 2;
    const py = lbl.y - pillH / 2;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...lbl.rgb);
    doc.setLineWidth(0.32);
    doc.roundedRect(px, py, pillW, pillH, pillH / 2, pillH / 2, 'FD');

    doc.setTextColor(30, 41, 59);
    doc.text(text, lbl.x, lbl.y + fontPt * 0.13, { align: 'center' });
  });
}

function drawStatusPill(
  doc: jsPDF,
  status: HomologationStatus,
  x: number,
  y: number,
  alignRight = false
) {
  const label = safePdfText(STATUS_CONFIG[status].label);
  const style = STATUS_RGB[status];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const textW = doc.getTextWidth(label);
  const pillW = textW + 8;
  const pillH = 6.2;
  const rx = alignRight ? x - pillW : x;

  doc.setFillColor(...style.bg);
  doc.setDrawColor(...style.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(rx, y, pillW, pillH, 3, 3, 'FD');

  doc.setFillColor(...style.dot);
  doc.circle(rx + 3.2, y + pillH / 2, 1.1, 'F');

  doc.setTextColor(...style.text);
  doc.text(label, rx + 5.6, y + 4.2);
}

function drawFooter(
  doc: jsPDF,
  projectName: string,
  pageNum: number,
  totalPages: number,
  company?: CompanyInfo
) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(margin, pageH - 11, pageW - margin, pageH - 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);

  const leftParts: string[] = [];
  if (company?.name?.trim()) {
    leftParts.push(company.name.trim());
  } else {
    leftParts.push('VoxFlow');
  }
  leftParts.push(projectName);
  if (company?.website?.trim()) {
    leftParts.push(company.website.trim());
  } else if (company?.email?.trim()) {
    leftParts.push(company.email.trim());
  }

  const maxLeftW = pageW - margin * 2 - 36;
  let leftText = safePdfText(leftParts.join('  |  '));
  while (doc.getTextWidth(leftText) > maxLeftW && leftText.length > 10) {
    leftText = leftText.slice(0, -4) + '...';
  }

  doc.text(leftText, margin, pageH - 6.5);
  doc.text(
    `Página ${pageNum} de ${totalPages}`,
    pageW - margin,
    pageH - 6.5,
    { align: 'right' }
  );
}

export async function exportProjectToPdf(
  project: ProtoProject,
  options: PdfExportOptions = DEFAULT_PDF_OPTIONS
): Promise<void> {
  if (project.screens.length === 0) {
    throw new Error('Adicione pelo menos uma tela antes de exportar o PDF.');
  }

  const useCompany =
    options.includeCompanyBranding && hasCompanyData(project.company)
      ? project.company
      : undefined;
  const brandRgb = parseHexColor(useCompany?.primaryColor);

  // Pre-rasterize all screenshots at high resolution (up to 2400px) + optional company logo
  const rasterMap = new Map<string, RasterizedImage>();
  const [, logoRaster] = await Promise.all([
    Promise.all(
      project.screens.map(async (s) => {
        const r = await rasterizeImage(s);
        rasterMap.set(s.id, r);
      })
    ),
    useCompany?.logoDataUrl
      ? rasterizeLogo(useCompany.logoDataUrl)
      : Promise.resolve(null),
  ]);

  const doc = new jsPDF({
    orientation: options.orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const baseW = doc.internal.pageSize.getWidth();
  const baseH = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentW = baseW - margin * 2;

  let hasAddedFirstPage = false;
  const ensurePage = (
    format: 'a4' | 'a3' = 'a4',
    orientation: 'landscape' | 'portrait' = options.orientation
  ) => {
    if (!hasAddedFirstPage) {
      hasAddedFirstPage = true;
      if (format !== 'a4' || orientation !== options.orientation) {
        doc.addPage(format, orientation);
        doc.deletePage(1);
      }
    } else {
      doc.addPage(format, orientation);
    }
  };

  // =====================================================
  // PAGE 1: COVER & HOMOLOGATION EXECUTIVE SUMMARY
  // =====================================================
  if (options.includeCover) {
    ensurePage('a4', options.orientation);

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, baseW, 40, 'F');
    doc.setFillColor(...brandRgb);
    doc.rect(0, 38.5, baseW, 1.5, 'F');

    let logoBoxReserve = 0;
    if (logoRaster) {
      const maxLogoW = 42;
      const maxLogoH = 19;
      const lScale = Math.min(
        maxLogoW / logoRaster.width,
        maxLogoH / logoRaster.height
      );
      const lw = logoRaster.width * lScale;
      const lh = logoRaster.height * lScale;
      const padX = 4;
      const padY = 3;
      const boxW = lw + padX * 2;
      const boxH = lh + padY * 2;
      const boxX = baseW - margin - boxW;
      const boxY = (38.5 - boxH) / 2;

      doc.setFillColor(255, 255, 255);
      doc.roundedRect(boxX, boxY, boxW, boxH, 2.5, 2.5, 'F');
      doc.addImage(
        logoRaster.dataUrl,
        'PNG',
        boxX + padX,
        boxY + padY,
        lw,
        lh,
        logoRaster.alias,
        'FAST'
      );
      logoBoxReserve = boxW + 8;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(165, 180, 252);
    const eyebrow = useCompany?.name?.trim()
      ? `${useCompany.name.trim().toUpperCase()}  -  APRESENTAÇÃO DE HOMOLOGAÇÃO`
      : 'VOXFLOW  -  APRESENTAÇÃO DE HOMOLOGAÇÃO DE PROTÓTIPO';
    doc.text(safePdfText(eyebrow), margin, 13);

    doc.setFontSize(20);
    doc.setTextColor(255, 255, 255);
    const titleMaxW = contentW - Math.max(20, logoBoxReserve);
    const titleLines = doc.splitTextToSize(safePdfText(project.name), titleMaxW);
    doc.text(titleLines[0] || safePdfText(project.name), margin, 24);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(203, 213, 225);
    const exportDate = new Date().toLocaleString('pt-BR');
    doc.text(safePdfText(`Gerado em ${exportDate}`), margin, 32.5);

    let cursorY = 47;

    if (useCompany) {
      const companyTitle = useCompany.name?.trim() || '';
      const companyTagline = useCompany.tagline?.trim() || '';
      const detailParts: string[] = [];
      if (useCompany.document?.trim())
        detailParts.push(`CNPJ/Doc: ${useCompany.document.trim()}`);
      if (useCompany.email?.trim())
        detailParts.push(useCompany.email.trim());
      if (useCompany.phone?.trim())
        detailParts.push(useCompany.phone.trim());
      if (useCompany.website?.trim())
        detailParts.push(useCompany.website.trim());
      if (useCompany.address?.trim())
        detailParts.push(useCompany.address.trim());

      if (companyTitle || companyTagline || detailParts.length > 0) {
        const detailsText = safePdfText(detailParts.join('  |  '));
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        const detailLines = detailsText
          ? doc.splitTextToSize(detailsText, contentW - 10).slice(0, 2)
          : [];
        const hasHeaderLine = Boolean(companyTitle || companyTagline);
        const cardH =
          (hasHeaderLine ? 6.5 : 0) +
          (detailLines.length > 0 ? detailLines.length * 4 + 2 : 0) +
          4;

        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.3);
        doc.roundedRect(margin, cursorY, contentW, cardH, 2, 2, 'FD');

        doc.setFillColor(...brandRgb);
        doc.roundedRect(margin, cursorY, 2, cardH, 1, 1, 'F');

        let cy = cursorY + 5.5;
        if (hasHeaderLine) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.5);
          doc.setTextColor(15, 23, 42);
          const headerText = companyTitle
            ? companyTagline
              ? `${companyTitle}  -  ${companyTagline}`
              : companyTitle
            : companyTagline;
          doc.text(safePdfText(headerText), margin + 5.5, cy);
          cy += 5;
        }
        if (detailLines.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.2);
          doc.setTextColor(71, 85, 105);
          doc.text(detailLines, margin + 5.5, cy);
        }

        cursorY += cardH + 5;
      }
    }

    if (project.description) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(51, 65, 85);
      const descLines = doc.splitTextToSize(safePdfText(project.description), contentW);
      doc.text(descLines.slice(0, 3), margin, cursorY);
      cursorY += Math.min(3, descLines.length) * 5 + 4;
    }

    const total = project.screens.length;
    const approved = project.screens.filter((s) => s.status === 'approved').length;
    const inReview = project.screens.filter((s) => s.status === 'in_review').length;
    const changes = project.screens.filter(
      (s) => s.status === 'changes_requested'
    ).length;
    const pending = project.screens.filter((s) => s.status === 'pending').length;

    const kpis: { label: string; value: number; accent: RGB }[] = [
      { label: 'Total de Telas', value: total, accent: [79, 70, 229] },
      { label: 'Aprovadas', value: approved, accent: [16, 185, 129] },
      { label: 'Em Revisão', value: inReview, accent: [245, 158, 11] },
      { label: 'Ajuste Solicitado', value: changes, accent: [244, 63, 94] },
      { label: 'Pendentes', value: pending, accent: [100, 116, 139] },
    ];

    const kpiGap = 4;
    const kpiW = (contentW - kpiGap * (kpis.length - 1)) / kpis.length;
    const kpiH = 21;

    kpis.forEach((kpi, idx) => {
      const kx = margin + idx * (kpiW + kpiGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(kx, cursorY, kpiW, kpiH, 2.5, 2.5, 'FD');

      doc.setFillColor(...kpi.accent);
      doc.roundedRect(kx, cursorY, 2.2, kpiH, 1, 1, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(safePdfText(kpi.label), kx + 5.5, cursorY + 7);

      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42);
      doc.text(String(kpi.value), kx + 5.5, cursorY + 16.5);
    });

    cursorY += kpiH + 6;

    const pct = total > 0 ? Math.round((approved / total) * 100) : 0;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      safePdfText(`Progresso de Homologação: ${pct}% aprovado (${approved}/${total} telas)`),
      margin,
      cursorY
    );
    cursorY += 3;

    doc.setFillColor(226, 232, 240);
    doc.roundedRect(margin, cursorY, contentW, 4, 2, 2, 'F');

    let barX = margin;
    const segments: { count: number; color: RGB }[] = [
      { count: approved, color: [16, 185, 129] },
      { count: inReview, color: [245, 158, 11] },
      { count: changes, color: [244, 63, 94] },
    ];
    segments.forEach((seg) => {
      if (seg.count <= 0) return;
      const sw = (seg.count / total) * contentW;
      doc.setFillColor(...seg.color);
      doc.roundedRect(barX, cursorY, sw, 4, 1.5, 1.5, 'F');
      barX += sw;
    });

    cursorY += 11;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(safePdfText('Índice de Telas e Status'), margin, cursorY);
    cursorY += 4.5;

    doc.setFillColor(241, 245, 249);
    doc.roundedRect(margin, cursorY, contentW, 7.5, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text('#', margin + 3, cursorY + 5);
    doc.text('TELA', margin + 12, cursorY + 5);
    doc.text('STATUS', margin + contentW * 0.52, cursorY + 5);
    doc.text('FLUXOS', margin + contentW * 0.74, cursorY + 5);
    doc.text('COMENTÁRIOS', margin + contentW * 0.87, cursorY + 5);
    cursorY += 9;

    const maxTableY = baseH - 18;
    project.screens.forEach((screen, idx) => {
      if (cursorY > maxTableY) {
        doc.addPage('a4', options.orientation);
        cursorY = 18;
      }

      const outgoingCount = project.edges.filter(
        (e) => e.sourceScreenId === screen.id
      ).length;
      const openPins = screen.comments.filter((c) => !c.resolved).length;

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, cursorY - 4.5, contentW, 8.5, 'F');
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(String(idx + 1).padStart(2, '0'), margin + 3, cursorY + 1);

      doc.setTextColor(15, 23, 42);
      const rawTitle = screen.isStart
        ? `${screen.title} (Início)`
        : screen.title;
      const truncatedTitle =
        rawTitle.length > 44 ? rawTitle.slice(0, 42) + '...' : rawTitle;
      doc.text(safePdfText(truncatedTitle), margin + 12, cursorY + 1);

      drawStatusPill(doc, screen.status, margin + contentW * 0.52, cursorY - 3.3);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `${outgoingCount} ${outgoingCount === 1 ? 'saída' : 'saídas'}`,
        margin + contentW * 0.74,
        cursorY + 1
      );
      doc.text(
        `${screen.comments.length} (${openPins} abertos)`,
        margin + contentW * 0.87,
        cursorY + 1
      );

      cursorY += 8.8;
    });
  }

  // =====================================================
  // PAGE 2: FULL VECTOR VISUAL FLOW MAP (A3 OR A4 LANDSCAPE)
  // =====================================================
  if (options.includeFlowMap) {
    const mapFormat = options.largeFlowMapPage ? 'a3' : 'a4';
    ensurePage(mapFormat, 'landscape');

    const mapPageW = doc.internal.pageSize.getWidth();
    const mapPageH = doc.internal.pageSize.getHeight();
    const mapContentW = mapPageW - margin * 2;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(safePdfText('Mapa Visual do Fluxo de Telas (Vetorial — Alta Definição)'), margin, 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      safePdfText(
        `${project.screens.length} telas conectadas por ${project.edges.length} transições  |  Roxo: principal  |  Azul tracejado: alternativo  |  Vermelho tracejado: erro  |  Aplique zoom livremente para inspecionar os prints`
      ),
      margin,
      21.5
    );

    if (logoRaster) {
      const mScale = Math.min(34 / logoRaster.width, 10 / logoRaster.height);
      const lw = logoRaster.width * mScale;
      const lh = logoRaster.height * mScale;
      doc.addImage(
        logoRaster.dataUrl,
        'PNG',
        mapPageW - margin - lw,
        10.5 + (10 - lh) / 2,
        lw,
        lh,
        logoRaster.alias,
        'FAST'
      );
    } else if (useCompany?.name?.trim()) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...brandRgb);
      doc.text(
        safePdfText(useCompany.name.trim()),
        mapPageW - margin,
        16,
        { align: 'right' }
      );
    }

    drawVectorFlowMap(
      doc,
      project,
      rasterMap,
      margin,
      25,
      mapContentW,
      mapPageH - 40
    );
  }

  // =====================================================
  // PAGES 3..N: ONE DEDICATED SLIDE PER SCREEN
  // =====================================================
  project.screens.forEach((screen, idx) => {
    ensurePage('a4', options.orientation);

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const pageContentW = pageW - margin * 2;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.rect(0, 0, pageW, 20, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...brandRgb);
    const stepTag = screen.isStart
      ? `TELA ${idx + 1} DE ${project.screens.length}  -  TELA INICIAL`
      : `TELA ${idx + 1} DE ${project.screens.length}`;
    doc.text(safePdfText(stepTag), margin, 7.5);

    doc.setFontSize(13.5);
    doc.setTextColor(15, 23, 42);
    doc.text(safePdfText(screen.title), margin, 15.2);

    drawStatusPill(doc, screen.status, pageW - margin, 7, true);

    if (logoRaster) {
      const statusLabel = safePdfText(STATUS_CONFIG[screen.status].label);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      const pillW = doc.getTextWidth(statusLabel) + 8;

      const sScale = Math.min(26 / logoRaster.width, 9.5 / logoRaster.height);
      const lw = logoRaster.width * sScale;
      const lh = logoRaster.height * sScale;
      const lx = pageW - margin - pillW - 6 - lw;
      const ly = (20 - lh) / 2;
      doc.addImage(
        logoRaster.dataUrl,
        'PNG',
        lx,
        ly,
        lw,
        lh,
        logoRaster.alias,
        'FAST'
      );
    }

    const isLandscape = options.orientation === 'landscape';
    const topY = 25;
    const bottomLimit = pageH - 15;
    const availH = bottomLimit - topY;

    const imgBoxX = margin;
    const imgBoxY = topY;
    const imgBoxW = isLandscape ? pageContentW * 0.62 : pageContentW;
    const imgBoxH = isLandscape ? availH : availH * 0.54;

    const infoX = isLandscape ? imgBoxX + imgBoxW + 6 : margin;
    const infoY = isLandscape ? topY : imgBoxY + imgBoxH + 6;
    const infoW = isLandscape ? pageContentW - imgBoxW - 6 : pageContentW;
    const infoMaxY = bottomLimit;

    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.roundedRect(imgBoxX, imgBoxY, imgBoxW, imgBoxH, 2.5, 2.5, 'FD');

    const raster = rasterMap.get(screen.id);
    if (raster) {
      const pad = 3;
      const scale = Math.min(
        (imgBoxW - pad * 2) / raster.width,
        (imgBoxH - pad * 2) / raster.height
      );
      const dw = raster.width * scale;
      const dh = raster.height * scale;
      const dx = imgBoxX + (imgBoxW - dw) / 2;
      const dy = imgBoxY + (imgBoxH - dh) / 2;

      doc.addImage(
        raster.dataUrl,
        'PNG',
        dx,
        dy,
        dw,
        dh,
        raster.alias,
        'FAST'
      );

      if (options.showHotspotsOnPrints && screen.hotspots.length > 0) {
        screen.hotspots.forEach((hs, hIdx) => {
          const hx = dx + (hs.x / 100) * dw;
          const hy = dy + (hs.y / 100) * dh;
          const hw = (hs.width / 100) * dw;
          const hh = (hs.height / 100) * dh;

          doc.setDrawColor(79, 70, 229);
          doc.setLineWidth(0.55);
          doc.roundedRect(hx, hy, hw, hh, 1.2, 1.2, 'S');

          const badgeLabel = `#${hIdx + 1}`;
          doc.setFillColor(79, 70, 229);
          doc.roundedRect(hx, Math.max(dy, hy - 4.4), 7, 4.4, 1, 1, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.8);
          doc.setTextColor(255, 255, 255);
          doc.text(badgeLabel, hx + 3.5, Math.max(dy, hy - 4.4) + 3.1, {
            align: 'center',
          });
        });
      }

      if (options.showCommentPinsOnPrints && screen.comments.length > 0) {
        screen.comments.forEach((pin, cIdx) => {
          const px = dx + (pin.x / 100) * dw;
          const py = dy + (pin.y / 100) * dh;
          const pinColor: RGB = pin.resolved
            ? [100, 116, 139]
            : COMMENT_PIN_RGB[pin.category] || [245, 158, 11];

          doc.setFillColor(...pinColor);
          doc.setDrawColor(255, 255, 255);
          doc.setLineWidth(0.5);
          doc.circle(px, py, 2.7, 'FD');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7);
          doc.setTextColor(255, 255, 255);
          doc.text(String(cIdx + 1), px, py + 0.9, { align: 'center' });
        });
      }
    }

    let curY = infoY;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(79, 70, 229);
    doc.text('NOTAS E CRITÉRIOS DE ACEITE', infoX, curY + 3.5);
    curY += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const noteText =
      screen.description.trim() || 'Nenhuma nota cadastrada para esta tela.';
    const noteLines = doc.splitTextToSize(safePdfText(noteText), infoW);
    const shownNotes = noteLines.slice(0, isLandscape ? 6 : 3);
    doc.text(shownNotes, infoX, curY + 2);
    curY += shownNotes.length * 4 + 5;

    const outgoingEdges = project.edges.filter(
      (e) => e.sourceScreenId === screen.id
    );

    if (curY < infoMaxY - 14) {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(infoX, curY, infoX + infoW, curY);
      curY += 4.5;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(79, 70, 229);
      doc.text(
        safePdfText(`FLUXOS DE SAÍDA (${outgoingEdges.length})`),
        infoX,
        curY
      );
      curY += 4.5;

      if (outgoingEdges.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text('Sem fluxos de saída configurados.', infoX, curY + 1);
        curY += 6;
      } else {
        outgoingEdges.forEach((edge) => {
          if (curY > infoMaxY - 10) return;
          const target = project.screens.find((s) => s.id === edge.targetScreenId);
          const hsIdx = edge.hotspotId
            ? screen.hotspots.findIndex((h) => h.id === edge.hotspotId)
            : -1;
          const prefix = hsIdx >= 0 ? `[#${hsIdx + 1}] ` : '- ';
          const kindShort =
            edge.kind === 'error'
              ? ' (Erro)'
              : edge.kind === 'alternative'
                ? ' (Alt.)'
                : '';
          const line = `${prefix}${edge.label || 'Navegar'} -> ${target?.title || 'Tela'}${kindShort}`;
          const wrapped = doc.splitTextToSize(safePdfText(line), infoW - 2);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(30, 41, 59);
          doc.text(wrapped.slice(0, 2), infoX + 1, curY + 1.5);
          curY += Math.min(2, wrapped.length) * 3.8 + 1.5;
        });
      }
    }

    if (curY < infoMaxY - 14) {
      curY += 2;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(infoX, curY, infoX + infoW, curY);
      curY += 4.5;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(180, 83, 9);
      doc.text(
        safePdfText(`COMENTÁRIOS / PINS (${screen.comments.length})`),
        infoX,
        curY
      );
      curY += 4.5;

      if (screen.comments.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text('Nenhum comentário registrado.', infoX, curY + 1);
      } else {
        screen.comments.forEach((pin, cIdx) => {
          if (curY > infoMaxY - 10) return;
          const catLabel = COMMENT_CATEGORY_CONFIG[pin.category].label;
          const statusTag = pin.resolved ? ' [Resolvido]' : '';
          const header = `${cIdx + 1}. ${pin.author || 'Revisor'} - ${catLabel}${statusTag}`;

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.8);
          doc.setTextColor(15, 23, 42);
          doc.text(safePdfText(header), infoX + 1, curY + 1.5);
          curY += 3.8;

          const bodyLines = doc.splitTextToSize(
            safePdfText(pin.text || '(sem texto)'),
            infoW - 3
          );
          const maxBodyLines = Math.max(
            1,
            Math.min(4, Math.floor((infoMaxY - curY) / 3.7))
          );
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.8);
          doc.setTextColor(71, 85, 105);
          doc.text(bodyLines.slice(0, maxBodyLines), infoX + 3, curY + 1);
          curY += Math.min(maxBodyLines, bodyLines.length) * 3.7 + 2.5;
        });
      }
    }
  });

  // Add page numbers & footers to all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawFooter(doc, project.name, p, totalPages, useCompany);
  }

  const safeFileName = project.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  doc.save(`${safeFileName || 'voxflow'}-homologacao.pdf`);
}

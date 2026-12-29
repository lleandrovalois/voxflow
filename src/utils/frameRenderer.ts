import { DesignDocument, DesignNode } from '../types/design';
import { getPolygonPoints, getStarPoints } from './designHelpers';
import { getVectorNodeSvgPath } from './vectorEngine';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  if (radius === 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function applyStrokeStyle(ctx: CanvasRenderingContext2D, node: DesignNode) {
  if (node.strokeStyle === 'dashed') {
    ctx.setLineDash([Math.max(6, node.strokeWidth * 3), Math.max(4, node.strokeWidth * 2)]);
  } else if (node.strokeStyle === 'dotted') {
    ctx.setLineDash([node.strokeWidth, node.strokeWidth * 2]);
  } else {
    ctx.setLineDash([]);
  }
}

function drawWrappedText(ctx: CanvasRenderingContext2D, node: DesignNode) {
  const text = node.text ?? '';
  if (!text) return;

  const fontSize = node.fontSize ?? 16;
  const fontWeight = node.fontWeight ?? 400;
  const fontFamily = node.fontFamily ?? 'Inter, system-ui, sans-serif';
  const lineHeightPx = fontSize * (node.lineHeight ?? 1.3);
  const align = node.textAlign ?? 'left';

  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  ctx.fillStyle = node.fill === 'transparent' ? '#0f172a' : node.fill;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;

  const maxWidth = Math.max(10, node.width);
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let currentLine = '';
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width <= maxWidth || !currentLine) {
        currentLine = testLine;
      } else {
        lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) lines.push(currentLine);
  }

  const drawX =
    align === 'center' ? node.width / 2 : align === 'right' ? node.width : 0;

  lines.forEach((line, idx) => {
    ctx.fillText(line, drawX, idx * lineHeightPx);
  });
}

async function preloadNodeImages(
  doc: DesignDocument,
  rootId: string
): Promise<Map<string, HTMLImageElement>> {
  const imageMap = new Map<string, HTMLImageElement>();
  const stack = [rootId];
  const tasks: Promise<void>[] = [];

  while (stack.length > 0) {
    const id = stack.pop()!;
    const node = doc.nodes[id];
    if (!node || !node.visible) continue;
    if (node.type === 'image' && node.imageDataUrl) {
      const src = node.imageDataUrl;
      tasks.push(
        loadImage(src)
          .then((img) => {
            imageMap.set(id, img);
          })
          .catch(() => {
            // Skip broken images gracefully
          })
      );
    }
    const children = doc.childrenById[id];
    if (children) stack.push(...children);
  }

  await Promise.all(tasks);
  return imageMap;
}

function renderNode(
  ctx: CanvasRenderingContext2D,
  doc: DesignDocument,
  nodeId: string,
  imageMap: Map<string, HTMLImageElement>,
  isRootFrame: boolean
) {
  const node = doc.nodes[nodeId];
  if (!node || !node.visible) return;

  ctx.save();

  if (!isRootFrame) {
    ctx.translate(node.x, node.y);
    if (node.rotation) {
      ctx.translate(node.width / 2, node.height / 2);
      ctx.rotate((node.rotation * Math.PI) / 180);
      ctx.translate(-node.width / 2, -node.height / 2);
    }
  }

  ctx.globalAlpha *= Math.max(0, Math.min(1, node.opacity));

  // Optional shadow
  if (node.shadow?.enabled) {
    ctx.shadowColor = node.shadow.color;
    ctx.shadowBlur = node.shadow.blur;
    ctx.shadowOffsetX = node.shadow.x;
    ctx.shadowOffsetY = node.shadow.y;
  }

  const hasFill = node.fill && node.fill !== 'transparent';
  const hasStroke =
    node.stroke && node.stroke !== 'transparent' && node.strokeWidth > 0;

  if (node.type === 'frame' || node.type === 'rectangle') {
    drawRoundedRectPath(ctx, 0, 0, node.width, node.height, node.cornerRadius);
    if (hasFill) {
      ctx.fillStyle = node.fill;
      ctx.fill();
    }
    if (hasStroke) {
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = node.stroke;
      ctx.lineWidth = node.strokeWidth;
      applyStrokeStyle(ctx, node);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  } else if (node.type === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(
      node.width / 2,
      node.height / 2,
      Math.max(0.5, node.width / 2),
      Math.max(0.5, node.height / 2),
      0,
      0,
      Math.PI * 2
    );
    if (hasFill) {
      ctx.fillStyle = node.fill;
      ctx.fill();
    }
    if (hasStroke) {
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = node.stroke;
      ctx.lineWidth = node.strokeWidth;
      applyStrokeStyle(ctx, node);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  } else if (node.type === 'polygon' || node.type === 'star') {
    const pts =
      node.type === 'polygon'
        ? getPolygonPoints(node.width, node.height, node.sides ?? 3)
        : getStarPoints(
            node.width,
            node.height,
            node.starPoints ?? 5,
            node.starInnerRadius ?? 0.42
          );
    if (pts.length > 0) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.closePath();
      if (hasFill) {
        ctx.fillStyle = node.fill;
        ctx.fill();
      }
      if (hasStroke) {
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = node.stroke;
        ctx.lineWidth = node.strokeWidth;
        applyStrokeStyle(ctx, node);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  } else if (node.type === 'vector') {
    const { d, viewBoxW, viewBoxH, fillRule } = getVectorNodeSvgPath(node);
    if (d) {
      ctx.save();
      const sx = node.width / Math.max(1, viewBoxW);
      const sy = node.height / Math.max(1, viewBoxH);
      ctx.scale(sx, sy);
      const p2d = new Path2D(d);
      if (hasFill) {
        ctx.fillStyle = node.fill;
        ctx.fill(p2d, fillRule);
      }
      if (hasStroke) {
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = node.stroke;
        ctx.lineWidth = node.strokeWidth / Math.max(0.01, (sx + sy) / 2);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        applyStrokeStyle(ctx, node);
        ctx.stroke(p2d);
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
  } else if (node.type === 'line' || node.type === 'arrow') {
    const strokeColor =
      node.stroke && node.stroke !== 'transparent' ? node.stroke : '#e2e8f0';
    const sw = Math.max(1, node.strokeWidth || 2);
    const midY = node.height / 2;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(node.width, midY);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = sw;
    ctx.lineCap = 'round';
    applyStrokeStyle(ctx, node);
    ctx.stroke();
    ctx.setLineDash([]);

    if (node.type === 'arrow') {
      const headLen = Math.max(10, sw * 4);
      ctx.beginPath();
      ctx.moveTo(node.width - headLen, midY - headLen * 0.55);
      ctx.lineTo(node.width, midY);
      ctx.lineTo(node.width - headLen, midY + headLen * 0.55);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = sw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  } else if (node.type === 'text') {
    drawWrappedText(ctx, node);
  } else if (node.type === 'image') {
    ctx.save();
    drawRoundedRectPath(ctx, 0, 0, node.width, node.height, node.cornerRadius);
    ctx.clip();
    const img = imageMap.get(node.id);
    if (img) {
      const fit = node.imageFit ?? 'cover';
      if (fit === 'fill') {
        ctx.drawImage(img, 0, 0, node.width, node.height);
      } else {
        const imgRatio = img.width / Math.max(1, img.height);
        const boxRatio = node.width / Math.max(1, node.height);
        let dw = node.width;
        let dh = node.height;
        let dx = 0;
        let dy = 0;
        if (fit === 'cover') {
          if (imgRatio > boxRatio) {
            dw = node.height * imgRatio;
            dx = (node.width - dw) / 2;
          } else {
            dh = node.width / imgRatio;
            dy = (node.height - dh) / 2;
          }
        } else {
          if (imgRatio > boxRatio) {
            dh = node.width / imgRatio;
            dy = (node.height - dh) / 2;
          } else {
            dw = node.height * imgRatio;
            dx = (node.width - dw) / 2;
          }
        }
        ctx.drawImage(img, dx, dy, dw, dh);
      }
    } else if (hasFill) {
      ctx.fillStyle = node.fill;
      ctx.fillRect(0, 0, node.width, node.height);
    }
    ctx.restore();

    if (hasStroke) {
      drawRoundedRectPath(ctx, 0, 0, node.width, node.height, node.cornerRadius);
      ctx.strokeStyle = node.stroke;
      ctx.lineWidth = node.strokeWidth;
      ctx.stroke();
    }
  }

  // Reset shadow before rendering children
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  // Render children (with optional clip for frames)
  const children = doc.childrenById[node.id] ?? [];
  if (children.length > 0) {
    ctx.save();
    if (node.type === 'frame' && node.clipContent) {
      drawRoundedRectPath(ctx, 0, 0, node.width, node.height, node.cornerRadius);
      ctx.clip();
    }
    for (const cid of children) {
      renderNode(ctx, doc, cid, imageMap, false);
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders a top-level Frame (and all its nested children) to a crisp PNG Data URL
 * so it integrates natively with VoxFlow's FlowCanvas, Hotspots, PresentationMode, and PDF Export.
 */
export async function renderFrameToDataUrl(
  doc: DesignDocument,
  frameId: string,
  maxDimension = 1800
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  const frame = doc.nodes[frameId];
  if (!frame) return null;

  const w = Math.max(1, Math.round(frame.width));
  const h = Math.max(1, Math.round(frame.height));

  // Choose scale up to 2x while respecting maxDimension to keep IndexedDB lean
  const idealScale = Math.min(2, maxDimension / Math.max(w, h));
  const scale = Math.max(0.5, idealScale);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);

  const imageMap = await preloadNodeImages(doc, frameId);
  renderNode(ctx, doc, frameId, imageMap, true);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: w,
    height: h,
  };
}

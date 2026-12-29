import { FlowEdge, ScreenNode } from '../types/project';

export const CARD_WIDTH = 272;
export const CARD_ESTIMATED_HEIGHT = 270;

export function getScreenCardHeight(screen: ScreenNode): number {
  const aspect =
    screen.imageWidth > 0 && screen.imageHeight > 0
      ? screen.imageHeight / screen.imageWidth
      : 0.65;
  const clampedAspect = Math.max(0.45, Math.min(1.15, aspect));
  const previewHeight = Math.round((CARD_WIDTH - 16) * clampedAspect);
  return 44 + previewHeight + 44 + 12;
}

export interface EdgeGeometry {
  path: string;
  midX: number;
  midY: number;
  /** Collision-resolved label center in world coordinates */
  labelX: number;
  labelY: number;
  startX: number;
  startY: number;
  c1x: number;
  c1y: number;
  c2x: number;
  c2y: number;
  endX: number;
  endY: number;
  routeType: 'forward' | 'vertical' | 'bypass' | 'return';
}

type RouteType = EdgeGeometry['routeType'];

interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function cubicPoint(
  t: number,
  p0: number,
  p1: number,
  p2: number,
  p3: number
): number {
  const mt = 1 - t;
  return (
    mt * mt * mt * p0 +
    3 * mt * mt * t * p1 +
    3 * mt * t * t * p2 +
    t * t * t * p3
  );
}

function distributePortOffset(index: number, count: number, span: number): number {
  if (count <= 1) return 0;
  const maxStep = 36;
  const usableSpan = Math.min(span, (count - 1) * maxStep);
  const step = usableSpan / (count - 1);
  return -usableSpan / 2 + index * step;
}

/**
 * Computes smart, non-overlapping geometries for ALL edges in the graph:
 * - Sorts & distributes ports along card edges so arrows never pile up on one pixel
 * - Detects intervening cards and routes long-jump / return arrows on dedicated non-overlapping lanes
 * - Resolves label-to-label and label-to-card collisions automatically
 */
export function computeAllEdgeGeometries(
  screens: ScreenNode[],
  edges: FlowEdge[]
): Map<string, EdgeGeometry> {
  const result = new Map<string, EdgeGeometry>();
  if (screens.length === 0 || edges.length === 0) return result;

  const screenById = new Map<string, ScreenNode>();
  const screenRects = new Map<string, Rect & { cx: number; cy: number; h: number }>();

  screens.forEach((s) => {
    const h = getScreenCardHeight(s);
    screenById.set(s.id, s);
    screenRects.set(s.id, {
      x1: s.x,
      y1: s.y,
      x2: s.x + CARD_WIDTH,
      y2: s.y + h,
      cx: s.x + CARD_WIDTH / 2,
      cy: s.y + h / 2,
      h,
    });
  });

  // Classify each edge's routing strategy
  interface ClassifiedEdge {
    edge: FlowEdge;
    src: Rect & { cx: number; cy: number; h: number };
    tgt: Rect & { cx: number; cy: number; h: number };
    routeType: RouteType;
    loopSide: 'top' | 'bottom';
    interveningScreens: (Rect & { cx: number; cy: number; h: number })[];
  }

  const classified: ClassifiedEdge[] = [];

  edges.forEach((edge) => {
    const src = screenRects.get(edge.sourceScreenId);
    const tgt = screenRects.get(edge.targetScreenId);
    if (!src || !tgt || edge.sourceScreenId === edge.targetScreenId) return;

    const dx = tgt.cx - src.cx;
    const dy = tgt.cy - src.cy;

    // Check if target is roughly in the same column (stacked vertically)
    if (Math.abs(dx) < CARD_WIDTH * 0.72 && Math.abs(dy) > 40) {
      classified.push({
        edge,
        src,
        tgt,
        routeType: 'vertical',
        loopSide: dy > 0 ? 'bottom' : 'top',
        interveningScreens: [],
      });
      return;
    }

    // Check if backward / return flow (target is to the left of source)
    if (tgt.x1 < src.x2 - 20) {
      const minX = Math.min(src.x1, tgt.x1) - 10;
      const maxX = Math.max(src.x2, tgt.x2) + 10;
      const inBetween = Array.from(screenRects.entries())
        .filter(([, r]) => r.x2 >= minX && r.x1 <= maxX)
        .map(([, r]) => r);

      // Prefer routing above or below based on average vertical position relative to corridor
      const minTop = Math.min(...inBetween.map((r) => r.y1));
      const maxBot = Math.max(...inBetween.map((r) => r.y2));
      const avgEdgeY = (src.cy + tgt.cy) / 2;
      const distTop = Math.abs(avgEdgeY - minTop);
      const distBot = Math.abs(maxBot - avgEdgeY);
      const loopSide: 'top' | 'bottom' = distBot <= distTop ? 'bottom' : 'top';

      classified.push({
        edge,
        src,
        tgt,
        routeType: 'return',
        loopSide,
        interveningScreens: inBetween,
      });
      return;
    }

    // Forward left-to-right edge: check if any OTHER screen blocks the direct corridor
    const corridorMinX = src.x2 + 10;
    const corridorMaxX = tgt.x1 - 10;
    const corridorMinY = Math.min(src.y1, tgt.y1) - 12;
    const corridorMaxY = Math.max(src.y2, tgt.y2) + 12;

    const blockers = Array.from(screenRects.entries())
      .filter(([id, r]) => {
        if (id === edge.sourceScreenId || id === edge.targetScreenId) return false;
        return (
          r.x2 > corridorMinX &&
          r.x1 < corridorMaxX &&
          r.y2 > corridorMinY &&
          r.y1 < corridorMaxY
        );
      })
      .map(([, r]) => r);

    if (blockers.length > 0) {
      const allInSpan = [src, tgt, ...blockers];
      const minTop = Math.min(...allInSpan.map((r) => r.y1));
      const maxBot = Math.max(...allInSpan.map((r) => r.y2));
      const avgY = (src.cy + tgt.cy) / 2;
      const loopSide: 'top' | 'bottom' =
        Math.abs(avgY - minTop) <= Math.abs(maxBot - avgY) ? 'top' : 'bottom';
      classified.push({
        edge,
        src,
        tgt,
        routeType: 'bypass',
        loopSide,
        interveningScreens: allInSpan,
      });
    } else {
      classified.push({
        edge,
        src,
        tgt,
        routeType: 'forward',
        loopSide: 'top',
        interveningScreens: [],
      });
    }
  });

  // Group outgoing & incoming ports by (screenId, side) and sort by neighbor position to eliminate crossings
  const outGroups = new Map<string, ClassifiedEdge[]>();
  const inGroups = new Map<string, ClassifiedEdge[]>();

  const getSides = (c: ClassifiedEdge): { outSide: string; inSide: string } => {
    if (c.routeType === 'forward') return { outSide: 'right', inSide: 'left' };
    if (c.routeType === 'vertical') {
      return c.tgt.cy > c.src.cy
        ? { outSide: 'bottom', inSide: 'top' }
        : { outSide: 'top', inSide: 'bottom' };
    }
    return { outSide: c.loopSide, inSide: c.loopSide };
  };

  classified.forEach((c) => {
    const { outSide, inSide } = getSides(c);
    const outKey = `${c.edge.sourceScreenId}:${outSide}`;
    const inKey = `${c.edge.targetScreenId}:${inSide}`;
    if (!outGroups.has(outKey)) outGroups.set(outKey, []);
    if (!inGroups.has(inKey)) inGroups.set(inKey, []);
    outGroups.get(outKey)!.push(c);
    inGroups.get(inKey)!.push(c);
  });

  // Sort port groups so wires stay parallel and don't twist
  outGroups.forEach((list, key) => {
    const side = key.split(':')[1];
    if (side === 'right' || side === 'left') {
      list.sort((a, b) => a.tgt.cy - b.tgt.cy || a.tgt.cx - b.tgt.cx);
    } else {
      list.sort((a, b) => a.tgt.cx - b.tgt.cx || a.tgt.cy - b.tgt.cy);
    }
  });

  inGroups.forEach((list, key) => {
    const side = key.split(':')[1];
    if (side === 'right' || side === 'left') {
      list.sort((a, b) => a.src.cy - b.src.cy || a.src.cx - b.src.cx);
    } else {
      list.sort((a, b) => a.src.cx - b.src.cx || a.src.cy - b.src.cy);
    }
  });

  // Assign dedicated non-overlapping vertical lanes for 'return' and 'bypass' arched edges
  const topLanes = classified
    .filter(
      (c) =>
        (c.routeType === 'return' || c.routeType === 'bypass') &&
        c.loopSide === 'top'
    )
    // Shorter spans go on inner lanes, longer spans arch cleanly over them!
    .sort(
      (a, b) =>
        Math.abs(a.tgt.cx - a.src.cx) - Math.abs(b.tgt.cx - b.src.cx)
    );

  const bottomLanes = classified
    .filter(
      (c) =>
        (c.routeType === 'return' || c.routeType === 'bypass') &&
        c.loopSide === 'bottom'
    )
    .sort(
      (a, b) =>
        Math.abs(a.tgt.cx - a.src.cx) - Math.abs(b.tgt.cx - b.src.cx)
    );

  const laneIndexByEdgeId = new Map<string, number>();
  topLanes.forEach((c, idx) => laneIndexByEdgeId.set(c.edge.id, idx));
  bottomLanes.forEach((c, idx) => laneIndexByEdgeId.set(c.edge.id, idx));

  // Build exact cubic bezier curves
  classified.forEach((c) => {
    const { outSide, inSide } = getSides(c);
    const outList = outGroups.get(`${c.edge.sourceScreenId}:${outSide}`) || [c];
    const inList = inGroups.get(`${c.edge.targetScreenId}:${inSide}`) || [c];
    const outIdx = outList.indexOf(c);
    const inIdx = inList.indexOf(c);

    let startX = c.src.cx;
    let startY = c.src.cy;
    let endX = c.tgt.cx;
    let endY = c.tgt.cy;
    let c1x = startX;
    let c1y = startY;
    let c2x = endX;
    let c2y = endY;
    let labelT = 0.5;

    if (c.routeType === 'forward') {
      const srcSpan = Math.max(40, c.src.h * 0.58);
      const tgtSpan = Math.max(40, c.tgt.h * 0.58);
      startX = c.src.x2;
      startY = c.src.cy + distributePortOffset(outIdx, outList.length, srcSpan);
      endX = c.tgt.x1;
      endY = c.tgt.cy + distributePortOffset(inIdx, inList.length, tgtSpan);

      const hDist = Math.max(60, endX - startX);
      const curve = Math.max(65, Math.min(200, hDist * 0.45));
      c1x = startX + curve;
      c1y = startY;
      c2x = endX - curve;
      c2y = endY;

      // Gently stagger label T when multiple edges fan out from the same screen
      if (outList.length > 1) {
        const offsets = [0.46, 0.54, 0.42, 0.58, 0.5];
        labelT = offsets[outIdx % offsets.length];
      }
    } else if (c.routeType === 'vertical') {
      const goingDown = c.tgt.cy > c.src.cy;
      const hSpan = CARD_WIDTH * 0.55;
      startX = c.src.cx + distributePortOffset(outIdx, outList.length, hSpan);
      startY = goingDown ? c.src.y2 : c.src.y1;
      endX = c.tgt.cx + distributePortOffset(inIdx, inList.length, hSpan);
      endY = goingDown ? c.tgt.y1 : c.tgt.y2;

      const vCurve = Math.max(48, Math.min(130, Math.abs(endY - startY) * 0.48));
      c1x = startX;
      c1y = goingDown ? startY + vCurve : startY - vCurve;
      c2x = endX;
      c2y = goingDown ? endY - vCurve : endY + vCurve;
    } else {
      // Dedicated arch lane above or below intervening cards (return or bypass)
      const laneIdx = laneIndexByEdgeId.get(c.edge.id) || 0;
      const hSpan = CARD_WIDTH * 0.52;
      const isTop = c.loopSide === 'top';

      startX = c.src.cx + distributePortOffset(outIdx, outList.length, hSpan);
      startY = isTop ? c.src.y1 : c.src.y2;
      endX = c.tgt.cx + distributePortOffset(inIdx, inList.length, hSpan);
      endY = isTop ? c.tgt.y1 : c.tgt.y2;

      const envelopeY = isTop
        ? Math.min(...c.interveningScreens.map((r) => r.y1), startY, endY)
        : Math.max(...c.interveningScreens.map((r) => r.y2), startY, endY);

      const laneClearance = 56 + laneIdx * 48;
      // Cubic bezier reaches 0.75 of control offset at t=0.5 when startY==endY;
      // compensate slightly so the actual curve apex clears the lane cleanly.
      const targetApexY = isTop
        ? envelopeY - laneClearance
        : envelopeY + laneClearance;

      const avgEndY = (startY + endY) / 2;
      const ctrlY = avgEndY + (targetApexY - avgEndY) * 1.32;

      c1x = startX;
      c1y = ctrlY;
      c2x = endX;
      c2y = ctrlY;
    }

    const midX = cubicPoint(labelT, startX, c1x, c2x, endX);
    const midY = cubicPoint(labelT, startY, c1y, c2y, endY);

    result.set(c.edge.id, {
      path: `M ${startX} ${startY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${endX} ${endY}`,
      midX,
      midY,
      labelX: midX,
      labelY: midY,
      startX,
      startY,
      c1x,
      c1y,
      c2x,
      c2y,
      endX,
      endY,
      routeType: c.routeType,
    });
  });

  // 4. Iterative Label Anti-Collision Solver (prevents pills from piling up on each other or on cards)
  interface LabelBox {
    edgeId: string;
    x: number;
    y: number;
    halfW: number;
    halfH: number;
  }

  const boxes: LabelBox[] = [];
  edges.forEach((edge) => {
    const geom = result.get(edge.id);
    if (!geom) return;
    const textLen = Math.min(28, (edge.label || 'Navegar').length);
    const estW = Math.max(76, Math.min(196, textLen * 6.8 + 30));
    boxes.push({
      edgeId: edge.id,
      x: geom.labelX,
      y: geom.labelY,
      halfW: estW / 2 + 6,
      halfH: 17,
    });
  });

  const allCardRects = Array.from(screenRects.values());

  for (let iter = 0; iter < 14; iter++) {
    let anyMoved = false;

    // Label vs Label separation
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const overlapX = a.halfW + b.halfW - Math.abs(a.x - b.x);
        const overlapY = a.halfH + b.halfH - Math.abs(a.y - b.y);
        if (overlapX > 0 && overlapY > 0) {
          anyMoved = true;
          const pushY = overlapY / 2 + 2;
          if (a.y <= b.y) {
            a.y -= pushY;
            b.y += pushY;
          } else {
            a.y += pushY;
            b.y -= pushY;
          }
        }
      }
    }

    // Label vs Screen Card avoidance
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      for (const card of allCardRects) {
        const cardCx = card.cx;
        const cardCy = card.cy;
        const cardHalfW = CARD_WIDTH / 2 + 8;
        const cardHalfH = card.h / 2 + 8;
        const ox = box.halfW + cardHalfW - Math.abs(box.x - cardCx);
        const oy = box.halfH + cardHalfH - Math.abs(box.y - cardCy);
        if (ox > 0 && oy > 0) {
          anyMoved = true;
          if (oy < ox) {
            box.y += box.y < cardCy ? -(oy + 2) : oy + 2;
          } else {
            box.x += box.x < cardCx ? -(ox + 2) : ox + 2;
          }
        }
      }
    }

    if (!anyMoved) break;
  }

  boxes.forEach((b) => {
    const geom = result.get(b.edgeId);
    if (geom) {
      geom.labelX = Math.round(b.x);
      geom.labelY = Math.round(b.y);
    }
  });

  return result;
}

/**
 * Legacy single-edge helper retained for compatibility when computing an isolated connector.
 */
export function computeEdgeGeometry(
  source: ScreenNode,
  target: ScreenNode,
  siblingIndex = 0,
  siblingCount = 1
): EdgeGeometry {
  const map = computeAllEdgeGeometries(
    [source, target],
    [
      {
        id: 'single',
        sourceScreenId: source.id,
        targetScreenId: target.id,
        label: '',
        kind: 'primary',
      },
    ]
  );
  const g = map.get('single');
  if (g) return g;
  const sh = getScreenCardHeight(source);
  const th = getScreenCardHeight(target);
  const offset = siblingCount > 1 ? (siblingIndex - (siblingCount - 1) / 2) * 28 : 0;
  const sx = source.x + CARD_WIDTH;
  const sy = source.y + sh / 2 + offset;
  const ex = target.x;
  const ey = target.y + th / 2 + offset;
  return {
    path: `M ${sx} ${sy} C ${sx + 90} ${sy}, ${ex - 90} ${ey}, ${ex} ${ey}`,
    midX: (sx + ex) / 2,
    midY: (sy + ey) / 2,
    labelX: (sx + ex) / 2,
    labelY: (sy + ey) / 2,
    startX: sx,
    startY: sy,
    c1x: sx + 90,
    c1y: sy,
    c2x: ex - 90,
    c2y: ey,
    endX: ex,
    endY: ey,
    routeType: 'forward',
  };
}

/**
 * Organizes screens into clean left-to-right topological columns with generous routing
 * corridors AND barycenter crossing minimization so arrows stay untangled and legible.
 */
export function autoLayoutScreens(
  screens: ScreenNode[],
  edges: FlowEdge[]
): ScreenNode[] {
  if (screens.length === 0) return screens;

  const adj = new Map<string, string[]>();
  const revAdj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  screens.forEach((s) => {
    adj.set(s.id, []);
    revAdj.set(s.id, []);
    inDegree.set(s.id, 0);
  });

  edges.forEach((e) => {
    if (e.sourceScreenId === e.targetScreenId) return;
    if (adj.has(e.sourceScreenId) && inDegree.has(e.targetScreenId)) {
      adj.get(e.sourceScreenId)!.push(e.targetScreenId);
      revAdj.get(e.targetScreenId)!.push(e.sourceScreenId);
      inDegree.set(e.targetScreenId, (inDegree.get(e.targetScreenId) || 0) + 1);
    }
  });

  const explicitStarts = screens.filter((s) => s.isStart).map((s) => s.id);
  const zeroIn = screens
    .filter((s) => (inDegree.get(s.id) || 0) === 0 && !explicitStarts.includes(s.id))
    .map((s) => s.id);

  const roots =
    explicitStarts.length > 0
      ? [...explicitStarts, ...zeroIn]
      : zeroIn.length > 0
        ? zeroIn
        : [screens[0].id];

  const layerById = new Map<string, number>();
  const queue: string[] = [];

  roots.forEach((id) => {
    if (!layerById.has(id)) {
      layerById.set(id, 0);
      queue.push(id);
    }
  });

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currLayer = layerById.get(curr) || 0;
    const neighbors = adj.get(curr) || [];
    for (const next of neighbors) {
      if (!layerById.has(next)) {
        layerById.set(next, currLayer + 1);
        queue.push(next);
      }
    }
  }

  let maxLayer = 0;
  layerById.forEach((l) => {
    if (l > maxLayer) maxLayer = l;
  });
  screens.forEach((s) => {
    if (!layerById.has(s.id)) {
      layerById.set(s.id, maxLayer + 1);
    }
  });

  const columns = new Map<number, ScreenNode[]>();
  screens.forEach((s) => {
    const l = layerById.get(s.id) || 0;
    if (!columns.has(l)) columns.set(l, []);
    columns.get(l)!.push(s);
  });

  const sortedLayers = Array.from(columns.keys()).sort((a, b) => a - b);

  // Barycenter ordering pass to minimize edge crossings between adjacent columns
  const orderIndex = new Map<string, number>();
  const refreshIndices = () => {
    sortedLayers.forEach((l) => {
      columns.get(l)!.forEach((s, idx) => orderIndex.set(s.id, idx));
    });
  };
  refreshIndices();

  for (let pass = 0; pass < 3; pass++) {
    // Forward sweep: sort column by average position of predecessors
    for (let i = 1; i < sortedLayers.length; i++) {
      const layer = sortedLayers[i];
      const col = columns.get(layer)!;
      col.sort((a, b) => {
        const predsA = (revAdj.get(a.id) || []).filter(
          (p) => (layerById.get(p) ?? 999) < layer
        );
        const predsB = (revAdj.get(b.id) || []).filter(
          (p) => (layerById.get(p) ?? 999) < layer
        );
        const avgA =
          predsA.length > 0
            ? predsA.reduce((acc, p) => acc + (orderIndex.get(p) || 0), 0) /
              predsA.length
            : orderIndex.get(a.id) || 0;
        const avgB =
          predsB.length > 0
            ? predsB.reduce((acc, p) => acc + (orderIndex.get(p) || 0), 0) /
              predsB.length
            : orderIndex.get(b.id) || 0;
        return avgA - avgB;
      });
    }
    refreshIndices();

    // Backward sweep: sort column by average position of successors
    for (let i = sortedLayers.length - 2; i >= 0; i--) {
      const layer = sortedLayers[i];
      const col = columns.get(layer)!;
      col.sort((a, b) => {
        const succA = (adj.get(a.id) || []).filter(
          (n) => (layerById.get(n) ?? -1) > layer
        );
        const succB = (adj.get(b.id) || []).filter(
          (n) => (layerById.get(n) ?? -1) > layer
        );
        const avgA =
          succA.length > 0
            ? succA.reduce((acc, n) => acc + (orderIndex.get(n) || 0), 0) /
              succA.length
            : orderIndex.get(a.id) || 0;
        const avgB =
          succB.length > 0
            ? succB.reduce((acc, n) => acc + (orderIndex.get(n) || 0), 0) /
              succB.length
            : orderIndex.get(b.id) || 0;
        return avgA - avgB;
      });
    }
    refreshIndices();
  }

  // Generous routing corridors so arrows & labels never crowd
  const COL_GAP = 240;
  const ROW_GAP = 104;
  const START_X = 90;
  const START_Y = 120;

  // Compute max column height to center columns vertically
  let maxColHeight = 0;
  sortedLayers.forEach((l) => {
    const col = columns.get(l)!;
    const h =
      col.reduce((acc, s) => acc + getScreenCardHeight(s), 0) +
      Math.max(0, col.length - 1) * ROW_GAP;
    if (h > maxColHeight) maxColHeight = h;
  });

  const updatedPositions = new Map<string, { x: number; y: number }>();

  sortedLayers.forEach((layer, colIdx) => {
    const colScreens = columns.get(layer)!;
    const totalColHeight =
      colScreens.reduce((acc, s) => acc + getScreenCardHeight(s), 0) +
      Math.max(0, colScreens.length - 1) * ROW_GAP;
    let currentY = START_Y + Math.round((maxColHeight - totalColHeight) / 2);

    colScreens.forEach((s) => {
      updatedPositions.set(s.id, {
        x: START_X + colIdx * (CARD_WIDTH + COL_GAP),
        y: Math.round(currentY),
      });
      currentY += getScreenCardHeight(s) + ROW_GAP;
    });
  });

  return screens.map((s) => {
    const pos = updatedPositions.get(s.id);
    return pos ? { ...s, x: pos.x, y: pos.y } : s;
  });
}

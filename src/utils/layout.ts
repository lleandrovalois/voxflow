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

export interface Point {
  x: number;
  y: number;
}

export interface EdgeGeometry {
  path: string;
  /** Orthogonal polyline vertices in world coordinates (strictly H/V segments) */
  points: Point[];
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
type Side = 'top' | 'bottom' | 'left' | 'right';

interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  h: number;
}

function distributePortOffset(
  index: number,
  count: number,
  span: number,
  maxStep = 26
): number {
  if (count <= 1) return 0;
  const usableSpan = Math.min(span, (count - 1) * maxStep);
  const step = usableSpan / (count - 1);
  return -usableSpan / 2 + index * step;
}

/**
 * Removes redundant / collinear points so orthogonal polylines stay minimal and crisp.
 */
function simplifyOrthogonalPoints(raw: Point[]): Point[] {
  const deduped: Point[] = [];
  for (const pt of raw) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.5) {
      deduped.push({ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 });
    }
  }
  if (deduped.length <= 2) return deduped;

  const cleaned: Point[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i++) {
    const a = cleaned[cleaned.length - 1];
    const b = deduped[i];
    const c = deduped[i + 1];
    const sameX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5;
    const sameY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5;
    if (!sameX && !sameY) {
      cleaned.push(b);
    }
  }
  cleaned.push(deduped[deduped.length - 1]);
  return cleaned;
}

/**
 * Builds an SVG path string with straight horizontal/vertical segments and
 * subtle rounded 90-degree corners for clean flowchart legibility.
 */
export function buildRoundedOrthogonalPath(
  points: Point[],
  cornerRadius = 10
): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  let d = `M ${points[0].x} ${points[0].y}`;

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 1 || len2 < 1) {
      d += ` L ${curr.x} ${curr.y}`;
      continue;
    }

    const r = Math.min(cornerRadius, len1 / 2, len2 / 2);
    const p1x = curr.x - (v1x / len1) * r;
    const p1y = curr.y - (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;

    d += ` L ${p1x} ${p1y} Q ${curr.x} ${curr.y} ${p2x} ${p2y}`;
  }

  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

/**
 * Finds the best point along an orthogonal polyline to anchor a label
 * (midpoint of the longest straight segment, preferring horizontal segments).
 */
function getLabelAnchorOnPolyline(points: Point[]): Point {
  if (points.length < 2) return points[0] || { x: 0, y: 0 };

  let bestScore = -1;
  let bestPt: Point = {
    x: (points[0].x + points[1].x) / 2,
    y: (points[0].y + points[1].y) / 2,
  };

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const isHorizontal = Math.abs(b.y - a.y) < 1;
    // Slight preference for horizontal segments so labels read naturally along the wire
    const score = len * (isHorizontal ? 1.25 : 1);
    if (score > bestScore) {
      bestScore = score;
      bestPt = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
  }
  return bestPt;
}

/**
 * Checks if a vertical segment at x from yA to yB intersects any screen rect (excluding src/tgt).
 */
function verticalSegmentBlocked(
  x: number,
  yA: number,
  yB: number,
  excludeIds: Set<string>,
  screenRects: Map<string, Rect>,
  pad = 10
): Rect | null {
  const minY = Math.min(yA, yB);
  const maxY = Math.max(yA, yB);
  for (const [id, r] of screenRects.entries()) {
    if (excludeIds.has(id)) continue;
    if (
      x > r.x1 - pad &&
      x < r.x2 + pad &&
      maxY > r.y1 - pad &&
      minY < r.y2 + pad
    ) {
      return r;
    }
  }
  return null;
}

/**
 * Checks if a horizontal segment at y from xA to xB intersects any screen rect (excluding src/tgt).
 */
function horizontalSegmentBlocked(
  y: number,
  xA: number,
  xB: number,
  excludeIds: Set<string>,
  screenRects: Map<string, Rect>,
  pad = 10
): Rect | null {
  const minX = Math.min(xA, xB);
  const maxX = Math.max(xA, xB);
  for (const [id, r] of screenRects.entries()) {
    if (excludeIds.has(id)) continue;
    if (
      y > r.y1 - pad &&
      y < r.y2 + pad &&
      maxX > r.x1 - pad &&
      minX < r.x2 + pad
    ) {
      return r;
    }
  }
  return null;
}

/**
 * Computes crisp orthogonal (Manhattan / 90-degree) geometries for ALL edges:
 * - Straight horizontal & vertical segments with subtle rounded corners
 * - Dedicated non-overlapping corridor lanes between rows and columns
 * - Sorted ports along card sides so parallel lines never twist or overlap
 * - Automatic label anti-collision solver
 */
export function computeAllEdgeGeometries(
  screens: ScreenNode[],
  edges: FlowEdge[]
): Map<string, EdgeGeometry> {
  const result = new Map<string, EdgeGeometry>();
  if (screens.length === 0 || edges.length === 0) return result;

  const screenRects = new Map<string, Rect>();
  screens.forEach((s) => {
    const h = getScreenCardHeight(s);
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

  interface ClassifiedEdge {
    edge: FlowEdge;
    src: Rect;
    tgt: Rect;
    routeType: RouteType;
    outSide: Side;
    inSide: Side;
    loopSide: 'top' | 'bottom';
    interveningScreens: Rect[];
  }

  const classified: ClassifiedEdge[] = [];

  edges.forEach((edge) => {
    const src = screenRects.get(edge.sourceScreenId);
    const tgt = screenRects.get(edge.targetScreenId);
    if (!src || !tgt || edge.sourceScreenId === edge.targetScreenId) return;

    const exclude = new Set([edge.sourceScreenId, edge.targetScreenId]);
    const dx = tgt.cx - src.cx;
    const dy = tgt.cy - src.cy;

    // 1. Target is cleanly in a row BELOW source (multi-row downward flow)
    if (tgt.y1 >= src.y2 + 24) {
      classified.push({
        edge,
        src,
        tgt,
        routeType: 'vertical',
        outSide: 'bottom',
        inSide: 'top',
        loopSide: 'bottom',
        interveningScreens: [],
      });
      return;
    }

    // 2. Target is cleanly in a row ABOVE source (multi-row upward flow)
    if (src.y1 >= tgt.y2 + 24) {
      classified.push({
        edge,
        src,
        tgt,
        routeType: 'vertical',
        outSide: 'top',
        inSide: 'bottom',
        loopSide: 'top',
        interveningScreens: [],
      });
      return;
    }

    // 3. Roughly same column, stacked vertically with tight gap
    if (Math.abs(dx) < CARD_WIDTH * 0.72 && Math.abs(dy) > 40) {
      const goingDown = dy > 0;
      classified.push({
        edge,
        src,
        tgt,
        routeType: 'vertical',
        outSide: goingDown ? 'bottom' : 'top',
        inSide: goingDown ? 'top' : 'bottom',
        loopSide: goingDown ? 'bottom' : 'top',
        interveningScreens: [],
      });
      return;
    }

    // 4. Same row, left-to-right forward flow
    if (tgt.x1 >= src.x2 - 20) {
      const corridorMinX = src.x2 + 6;
      const corridorMaxX = tgt.x1 - 6;
      const corridorMinY = Math.min(src.y1, tgt.y1) - 8;
      const corridorMaxY = Math.max(src.y2, tgt.y2) + 8;

      const blockers = Array.from(screenRects.entries())
        .filter(([id, r]) => {
          if (exclude.has(id)) return false;
          return (
            r.x2 > corridorMinX &&
            r.x1 < corridorMaxX &&
            r.y2 > corridorMinY &&
            r.y1 < corridorMaxY
          );
        })
        .map(([, r]) => r);

      if (blockers.length === 0) {
        classified.push({
          edge,
          src,
          tgt,
          routeType: 'forward',
          outSide: 'right',
          inSide: 'left',
          loopSide: 'top',
          interveningScreens: [],
        });
      } else {
        // Skip over intervening cards via clean bottom (or top) horizontal corridor
        const allInSpan = [src, tgt, ...blockers];
        const minTop = Math.min(...allInSpan.map((r) => r.y1));
        const maxBot = Math.max(...allInSpan.map((r) => r.y2));
        const avgY = (src.cy + tgt.cy) / 2;
        const loopSide: 'top' | 'bottom' =
          Math.abs(maxBot - avgY) <= Math.abs(avgY - minTop) ? 'bottom' : 'top';
        classified.push({
          edge,
          src,
          tgt,
          routeType: 'bypass',
          outSide: loopSide,
          inSide: loopSide,
          loopSide,
          interveningScreens: allInSpan,
        });
      }
      return;
    }

    // 5. Same row, right-to-left return flow
    const minX = Math.min(src.x1, tgt.x1) - 10;
    const maxX = Math.max(src.x2, tgt.x2) + 10;
    const corridorMinY = Math.min(src.y1, tgt.y1) - 12;
    const corridorMaxY = Math.max(src.y2, tgt.y2) + 12;

    const inBetween = Array.from(screenRects.entries())
      .filter(([, r]) => {
        return (
          r.x2 >= minX &&
          r.x1 <= maxX &&
          r.y2 >= corridorMinY &&
          r.y1 <= corridorMaxY
        );
      })
      .map(([, r]) => r);

    // If adjacent right-to-left with NO blockers, allow clean direct left<-right
    const blockers = inBetween.filter((r) => r !== src && r !== tgt);
    if (blockers.length === 0 && src.x1 >= tgt.x2 + 24) {
      classified.push({
        edge,
        src,
        tgt,
        routeType: 'return',
        outSide: 'left',
        inSide: 'right',
        loopSide: 'bottom',
        interveningScreens: [],
      });
      return;
    }

    const spanRects = inBetween.length > 0 ? inBetween : [src, tgt];
    const minTop = Math.min(...spanRects.map((r) => r.y1));
    const maxBot = Math.max(...spanRects.map((r) => r.y2));
    const avgY = (src.cy + tgt.cy) / 2;
    const loopSide: 'top' | 'bottom' =
      Math.abs(maxBot - avgY) <= Math.abs(avgY - minTop) ? 'bottom' : 'top';

    classified.push({
      edge,
      src,
      tgt,
      routeType: 'return',
      outSide: loopSide,
      inSide: loopSide,
      loopSide,
      interveningScreens: spanRects,
    });
  });

  // Group outgoing & incoming ports by (screenId, side) and sort by neighbor position
  const outGroups = new Map<string, ClassifiedEdge[]>();
  const inGroups = new Map<string, ClassifiedEdge[]>();

  classified.forEach((c) => {
    const outKey = `${c.edge.sourceScreenId}:${c.outSide}`;
    const inKey = `${c.edge.targetScreenId}:${c.inSide}`;
    if (!outGroups.has(outKey)) outGroups.set(outKey, []);
    if (!inGroups.has(inKey)) inGroups.set(inKey, []);
    outGroups.get(outKey)!.push(c);
    inGroups.get(inKey)!.push(c);
  });

  outGroups.forEach((list, key) => {
    const side = key.split(':')[1] as Side;
    if (side === 'right' || side === 'left') {
      list.sort((a, b) => a.tgt.cy - b.tgt.cy || a.tgt.cx - b.tgt.cx);
    } else {
      list.sort((a, b) => a.tgt.cx - b.tgt.cx || a.tgt.cy - b.tgt.cy);
    }
  });

  inGroups.forEach((list, key) => {
    const side = key.split(':')[1] as Side;
    if (side === 'right' || side === 'left') {
      list.sort((a, b) => a.src.cy - b.src.cy || a.src.cx - b.src.cx);
    } else {
      list.sort((a, b) => a.src.cx - b.src.cx || a.src.cy - b.src.cy);
    }
  });

  // Track occupied horizontal and vertical corridor tracks so parallel wires stagger cleanly!
  interface TrackSegment {
    coord: number;
    min: number;
    max: number;
  }
  const usedHTracks: TrackSegment[] = [];
  const usedVTracks: TrackSegment[] = [];
  const TRACK_GAP = 14;

  const allocateHorizontalTrack = (
    preferredY: number,
    xA: number,
    xB: number,
    direction: 1 | -1,
    excludeIds: Set<string>
  ): number => {
    const minX = Math.min(xA, xB) - 6;
    const maxX = Math.max(xA, xB) + 6;
    let y = preferredY;

    for (let attempt = 0; attempt < 24; attempt++) {
      const hitsTrack = usedHTracks.some(
        (t) =>
          Math.abs(t.coord - y) < TRACK_GAP - 1 &&
          t.max >= minX &&
          t.min <= maxX
      );
      const hitsCard = horizontalSegmentBlocked(
        y,
        minX,
        maxX,
        excludeIds,
        screenRects,
        8
      );
      if (!hitsTrack && !hitsCard) {
        usedHTracks.push({ coord: y, min: minX, max: maxX });
        return y;
      }
      y += direction * TRACK_GAP;
    }

    usedHTracks.push({ coord: y, min: minX, max: maxX });
    return y;
  };

  const allocateVerticalTrack = (
    preferredX: number,
    yA: number,
    yB: number,
    direction: 1 | -1,
    excludeIds: Set<string>
  ): number => {
    const minY = Math.min(yA, yB) - 6;
    const maxY = Math.max(yA, yB) + 6;
    let x = preferredX;

    for (let attempt = 0; attempt < 20; attempt++) {
      const hitsTrack = usedVTracks.some(
        (t) =>
          Math.abs(t.coord - x) < TRACK_GAP - 1 &&
          t.max >= minY &&
          t.min <= maxY
      );
      const hitsCard = verticalSegmentBlocked(
        x,
        minY,
        maxY,
        excludeIds,
        screenRects,
        8
      );
      if (!hitsTrack && !hitsCard) {
        usedVTracks.push({ coord: x, min: minY, max: maxY });
        return x;
      }
      x += direction * TRACK_GAP;
    }

    usedVTracks.push({ coord: x, min: minY, max: maxY });
    return x;
  };

  // Sort edges so shorter spans claim inner tracks and longer spans route cleanly outside them
  const orderedForRouting = [...classified].sort((a, b) => {
    const distA = Math.abs(a.tgt.cx - a.src.cx) + Math.abs(a.tgt.cy - a.src.cy);
    const distB = Math.abs(b.tgt.cx - b.src.cx) + Math.abs(b.tgt.cy - b.src.cy);
    return distA - distB;
  });

  orderedForRouting.forEach((c) => {
    const outList = outGroups.get(`${c.edge.sourceScreenId}:${c.outSide}`) || [c];
    const inList = inGroups.get(`${c.edge.targetScreenId}:${c.inSide}`) || [c];
    const outIdx = outList.indexOf(c);
    const inIdx = inList.indexOf(c);
    const exclude = new Set([c.edge.sourceScreenId, c.edge.targetScreenId]);

    const srcVSpan = Math.max(40, c.src.h * 0.56);
    const tgtVSpan = Math.max(40, c.tgt.h * 0.56);
    const hSpan = CARD_WIDTH * 0.56;

    let startX = c.src.cx;
    let startY = c.src.cy;
    let endX = c.tgt.cx;
    let endY = c.tgt.cy;

    if (c.outSide === 'right') {
      startX = c.src.x2;
      startY = c.src.cy + distributePortOffset(outIdx, outList.length, srcVSpan);
    } else if (c.outSide === 'left') {
      startX = c.src.x1;
      startY = c.src.cy + distributePortOffset(outIdx, outList.length, srcVSpan);
    } else if (c.outSide === 'bottom') {
      startX = c.src.cx + distributePortOffset(outIdx, outList.length, hSpan);
      startY = c.src.y2;
    } else {
      startX = c.src.cx + distributePortOffset(outIdx, outList.length, hSpan);
      startY = c.src.y1;
    }

    if (c.inSide === 'left') {
      endX = c.tgt.x1;
      endY = c.tgt.cy + distributePortOffset(inIdx, inList.length, tgtVSpan);
    } else if (c.inSide === 'right') {
      endX = c.tgt.x2;
      endY = c.tgt.cy + distributePortOffset(inIdx, inList.length, tgtVSpan);
    } else if (c.inSide === 'top') {
      endX = c.tgt.cx + distributePortOffset(inIdx, inList.length, hSpan);
      endY = c.tgt.y1;
    } else {
      endX = c.tgt.cx + distributePortOffset(inIdx, inList.length, hSpan);
      endY = c.tgt.y2;
    }

    let rawPoints: Point[] = [];

    if (
      (c.outSide === 'right' && c.inSide === 'left') ||
      (c.outSide === 'left' && c.inSide === 'right')
    ) {
      // Horizontal connection between adjacent screens
      if (Math.abs(startY - endY) <= 4) {
        const flatY = Math.round((startY + endY) / 2);
        startY = flatY;
        endY = flatY;
        rawPoints = [
          { x: startX, y: startY },
          { x: endX, y: endY },
        ];
      } else {
        const midGapX = (startX + endX) / 2;
        const dir: 1 | -1 = c.outSide === 'right' ? 1 : -1;
        const chanX = allocateVerticalTrack(midGapX, startY, endY, dir, exclude);
        rawPoints = [
          { x: startX, y: startY },
          { x: chanX, y: startY },
          { x: chanX, y: endY },
          { x: endX, y: endY },
        ];
      }
    } else if (
      (c.outSide === 'bottom' && c.inSide === 'top') ||
      (c.outSide === 'top' && c.inSide === 'bottom')
    ) {
      // Multi-row or vertical connection: exit bottom/top -> horizontal corridor -> enter top/bottom
      const goingDown = c.outSide === 'bottom';
      if (
        Math.abs(startX - endX) <= 4 &&
        !verticalSegmentBlocked(startX, startY, endY, exclude, screenRects, 8)
      ) {
        const flatX = Math.round((startX + endX) / 2);
        startX = flatX;
        endX = flatX;
        rawPoints = [
          { x: startX, y: startY },
          { x: endX, y: endY },
        ];
      } else {
        // Place the horizontal corridor cleanly in the gap between the rows
        const gap = Math.abs(endY - startY);
        const preferredY = goingDown
          ? startY + Math.min(Math.max(24, gap * 0.45), Math.max(24, gap - 22))
          : startY - Math.min(Math.max(24, gap * 0.45), Math.max(24, gap - 22));
        const chanY = allocateHorizontalTrack(
          preferredY,
          startX,
          endX,
          goingDown ? 1 : -1,
          exclude
        );

        // If dropping vertically into endX from chanY hits an intermediate row, jog around it
        const blocker = verticalSegmentBlocked(
          endX,
          chanY,
          endY,
          exclude,
          screenRects,
          8
        );
        if (blocker) {
          const goRight = Math.abs(endX - blocker.x2) <= Math.abs(endX - blocker.x1);
          const sideX = allocateVerticalTrack(
            goRight ? blocker.x2 + 24 : blocker.x1 - 24,
            chanY,
            endY,
            goRight ? 1 : -1,
            exclude
          );
          const approachY = allocateHorizontalTrack(
            goingDown ? endY - 22 : endY + 22,
            sideX,
            endX,
            goingDown ? -1 : 1,
            exclude
          );
          rawPoints = [
            { x: startX, y: startY },
            { x: startX, y: chanY },
            { x: sideX, y: chanY },
            { x: sideX, y: approachY },
            { x: endX, y: approachY },
            { x: endX, y: endY },
          ];
        } else {
          rawPoints = [
            { x: startX, y: startY },
            { x: startX, y: chanY },
            { x: endX, y: chanY },
            { x: endX, y: endY },
          ];
        }
      }
    } else {
      // Same-side bypass or return (top->top or bottom->bottom)
      const isTop = c.loopSide === 'top';
      const envelopeY = isTop
        ? Math.min(...c.interveningScreens.map((r) => r.y1), startY, endY)
        : Math.max(...c.interveningScreens.map((r) => r.y2), startY, endY);
      const preferredY = isTop ? envelopeY - 28 : envelopeY + 28;
      const laneY = allocateHorizontalTrack(
        preferredY,
        startX,
        endX,
        isTop ? -1 : 1,
        exclude
      );

      rawPoints = [
        { x: startX, y: startY },
        { x: startX, y: laneY },
        { x: endX, y: laneY },
        { x: endX, y: endY },
      ];
    }

    const points = simplifyOrthogonalPoints(rawPoints);
    const path = buildRoundedOrthogonalPath(points, 10);
    const anchor = getLabelAnchorOnPolyline(points);
    const secondPt = points[1] || { x: endX, y: endY };
    const prevLastPt = points[points.length - 2] || { x: startX, y: startY };

    result.set(c.edge.id, {
      path,
      points,
      midX: anchor.x,
      midY: anchor.y,
      labelX: anchor.x,
      labelY: anchor.y,
      startX,
      startY,
      c1x: secondPt.x,
      c1y: secondPt.y,
      c2x: prevLastPt.x,
      c2y: prevLastPt.y,
      endX,
      endY,
      routeType: c.routeType,
    });
  });

  // Iterative Label Anti-Collision Solver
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

    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      for (const card of allCardRects) {
        const cardHalfW = CARD_WIDTH / 2 + 8;
        const cardHalfH = card.h / 2 + 8;
        const ox = box.halfW + cardHalfW - Math.abs(box.x - card.cx);
        const oy = box.halfH + cardHalfH - Math.abs(box.y - card.cy);
        if (ox > 0 && oy > 0) {
          anyMoved = true;
          if (oy < ox) {
            box.y += box.y < card.cy ? -(oy + 2) : oy + 2;
          } else {
            box.x += box.x < card.cx ? -(ox + 2) : ox + 2;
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
  const midX = (sx + ex) / 2;
  const points: Point[] =
    Math.abs(sy - ey) <= 4
      ? [
          { x: sx, y: sy },
          { x: ex, y: sy },
        ]
      : [
          { x: sx, y: sy },
          { x: midX, y: sy },
          { x: midX, y: ey },
          { x: ex, y: ey },
        ];
  return {
    path: buildRoundedOrthogonalPath(points, 10),
    points,
    midX,
    midY: (sy + ey) / 2,
    labelX: midX,
    labelY: (sy + ey) / 2,
    startX: sx,
    startY: sy,
    c1x: midX,
    c1y: sy,
    c2x: midX,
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

  // Generous routing corridors so straight orthogonal wires & labels never crowd
  const COL_GAP = 160;
  const ROW_GAP = 120;
  const START_X = 90;
  const START_Y = 120;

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

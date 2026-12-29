import {
  AutoLayoutConfig,
  AutoLayoutDirection,
  DesignDocument,
  DesignNode,
} from '../types/design';
import {
  addNodeToDoc,
  createDesignNode,
  getAbsoluteBounds,
  getAbsolutePosition,
  getSelectionBounds,
  reparentNodeInDoc,
} from './designHelpers';

export function createDefaultAutoLayout(
  direction: AutoLayoutDirection = 'vertical'
): AutoLayoutConfig {
  return {
    enabled: true,
    direction,
    gap: 12,
    paddingTop: 16,
    paddingRight: 16,
    paddingBottom: 16,
    paddingLeft: 16,
    primaryAxisAlign: 'start',
    counterAxisAlign: 'start',
    wrap: false,
  };
}

export function isAutoLayoutFrame(node?: DesignNode | null): boolean {
  return Boolean(node && node.type === 'frame' && node.autoLayout?.enabled);
}

export function isControlledByAutoLayout(
  doc: DesignDocument,
  nodeId: string
): boolean {
  const node = doc.nodes[nodeId];
  if (!node || !node.parentId || node.layoutAbsolute) return false;
  return isAutoLayoutFrame(doc.nodes[node.parentId]);
}

function getFlowChildren(
  nodes: Record<string, DesignNode>,
  childrenById: Record<string, string[]>,
  frameId: string
): DesignNode[] {
  const ids = childrenById[frameId] ?? [];
  const result: DesignNode[] = [];
  for (const id of ids) {
    const child = nodes[id];
    if (child && child.visible && !child.layoutAbsolute) {
      result.push(child);
    }
  }
  return result;
}

/**
 * Layouts a single Auto Layout frame in-place on the mutable `nodes` map.
 */
function layoutSingleFrame(
  nodes: Record<string, DesignNode>,
  childrenById: Record<string, string[]>,
  frameId: string
): boolean {
  const frame = nodes[frameId];
  if (!frame || frame.type !== 'frame' || !frame.autoLayout?.enabled) {
    return false;
  }

  const al = frame.autoLayout;
  const isRow = al.direction === 'horizontal';
  const flowChildren = getFlowChildren(nodes, childrenById, frameId);
  const padL = Math.max(0, al.paddingLeft);
  const padR = Math.max(0, al.paddingRight);
  const padT = Math.max(0, al.paddingTop);
  const padB = Math.max(0, al.paddingBottom);
  const gap = Math.max(0, al.gap);

  let changed = false;

  const setNodeProp = (id: string, patch: Partial<DesignNode>) => {
    const cur = nodes[id];
    if (!cur) return;
    let diff = false;
    for (const [k, v] of Object.entries(patch)) {
      if ((cur as unknown as Record<string, unknown>)[k] !== v) {
        diff = true;
        break;
      }
    }
    if (diff) {
      nodes[id] = { ...cur, ...patch };
      changed = true;
    }
  };

  if (flowChildren.length === 0) {
    const nextW =
      frame.layoutSizingHorizontal === 'hug'
        ? Math.max(24, Math.round(padL + padR))
        : frame.width;
    const nextH =
      frame.layoutSizingVertical === 'hug'
        ? Math.max(24, Math.round(padT + padB))
        : frame.height;
    setNodeProp(frameId, { width: nextW, height: nextH });
    return changed;
  }

  const hugW = frame.layoutSizingHorizontal === 'hug';
  const hugH = frame.layoutSizingVertical === 'hug';

  // Wrap mode (horizontal or vertical multi-line)
  if (al.wrap && ((isRow && !hugW) || (!isRow && !hugH))) {
    const maxMain = Math.max(
      1,
      isRow ? frame.width - padL - padR : frame.height - padT - padB
    );
    const lines: DesignNode[][] = [];
    let currentLine: DesignNode[] = [];
    let lineMain = 0;

    for (const child of flowChildren) {
      const cMain = isRow ? child.width : child.height;
      const needed = currentLine.length === 0 ? cMain : lineMain + gap + cMain;
      if (currentLine.length > 0 && needed > maxMain) {
        lines.push(currentLine);
        currentLine = [child];
        lineMain = cMain;
      } else {
        currentLine.push(child);
        lineMain = needed;
      }
    }
    if (currentLine.length > 0) lines.push(currentLine);

    let crossCursor = isRow ? padT : padL;
    let maxLineMainUsed = 0;

    for (const line of lines) {
      const lineCross = Math.max(
        ...line.map((c) => (isRow ? c.height : c.width))
      );
      const sumMain = line.reduce(
        (acc, c) => acc + (isRow ? c.width : c.height),
        0
      );
      const gapsTotal = Math.max(0, line.length - 1) * gap;
      const totalLineMain = sumMain + gapsTotal;
      maxLineMainUsed = Math.max(maxLineMainUsed, totalLineMain);

      let mainCursor = isRow ? padL : padT;
      let effectiveGap = gap;

      if (al.primaryAxisAlign === 'center') {
        mainCursor += (maxMain - totalLineMain) / 2;
      } else if (al.primaryAxisAlign === 'end') {
        mainCursor += maxMain - totalLineMain;
      } else if (al.primaryAxisAlign === 'space-between' && line.length > 1) {
        effectiveGap = Math.max(0, (maxMain - sumMain) / (line.length - 1));
      }

      for (const child of line) {
        const cCross = isRow ? child.height : child.width;
        let crossPos = crossCursor;
        if (al.counterAxisAlign === 'center') {
          crossPos += (lineCross - cCross) / 2;
        } else if (al.counterAxisAlign === 'end') {
          crossPos += lineCross - cCross;
        }

        if (isRow) {
          setNodeProp(child.id, {
            x: Math.round(mainCursor),
            y: Math.round(crossPos),
          });
          mainCursor += child.width + effectiveGap;
        } else {
          setNodeProp(child.id, {
            x: Math.round(crossPos),
            y: Math.round(mainCursor),
          });
          mainCursor += child.height + effectiveGap;
        }
      }

      crossCursor += lineCross + gap;
    }

    const totalCrossUsed = Math.max(0, crossCursor - gap) + (isRow ? padB : padR);
    if (isRow && hugH) {
      setNodeProp(frameId, { height: Math.max(24, Math.round(totalCrossUsed)) });
    } else if (!isRow && hugW) {
      setNodeProp(frameId, { width: Math.max(24, Math.round(totalCrossUsed)) });
    }
    return changed;
  }

  // Standard single-axis Auto Layout (with Hug & Fill support!)
  const totalGaps = Math.max(0, flowChildren.length - 1) * gap;

  // 1. Determine frame size if Hug is active
  let frameW = frame.width;
  let frameH = frame.height;

  if (isRow) {
    if (hugW) {
      const sumW = flowChildren.reduce((acc, c) => acc + c.width, 0);
      frameW = Math.max(24, Math.round(padL + padR + sumW + totalGaps));
    }
    if (hugH) {
      const maxH = Math.max(...flowChildren.map((c) => c.height));
      frameH = Math.max(24, Math.round(padT + padB + maxH));
    }
  } else {
    if (hugH) {
      const sumH = flowChildren.reduce((acc, c) => acc + c.height, 0);
      frameH = Math.max(24, Math.round(padT + padB + sumH + totalGaps));
    }
    if (hugW) {
      const maxW = Math.max(...flowChildren.map((c) => c.width));
      frameW = Math.max(24, Math.round(padL + padR + maxW));
    }
  }

  setNodeProp(frameId, { width: frameW, height: frameH });

  const innerW = Math.max(1, frameW - padL - padR);
  const innerH = Math.max(1, frameH - padT - padB);
  const innerMain = isRow ? innerW : innerH;
  const innerCross = isRow ? innerH : innerW;

  // 2. Compute Fill sizes along main & cross axes
  const fillMainChildren = flowChildren.filter((c) =>
    isRow ? c.layoutSizingHorizontal === 'fill' : c.layoutSizingVertical === 'fill'
  );
  const fixedMainSum = flowChildren.reduce((acc, c) => {
    const isFill = isRow
      ? c.layoutSizingHorizontal === 'fill'
      : c.layoutSizingVertical === 'fill';
    return isFill ? acc : acc + (isRow ? c.width : c.height);
  }, 0);

  const fillMainSize =
    fillMainChildren.length > 0
      ? Math.max(
          8,
          (innerMain - fixedMainSum - totalGaps) / fillMainChildren.length
        )
      : 0;

  const resolvedSizes = flowChildren.map((c) => {
    const isFillMain = isRow
      ? c.layoutSizingHorizontal === 'fill'
      : c.layoutSizingVertical === 'fill';
    const isFillCross =
      al.counterAxisAlign === 'stretch' ||
      (isRow
        ? c.layoutSizingVertical === 'fill'
        : c.layoutSizingHorizontal === 'fill');

    const w = isRow
      ? isFillMain
        ? Math.round(fillMainSize)
        : c.width
      : isFillCross
      ? Math.round(innerCross)
      : c.width;

    const h = isRow
      ? isFillCross
        ? Math.round(innerCross)
        : c.height
      : isFillMain
      ? Math.round(fillMainSize)
      : c.height;

    return { child: c, w, h };
  });

  // 3. Position children along main & cross axes
  const totalContentMain =
    resolvedSizes.reduce((acc, it) => acc + (isRow ? it.w : it.h), 0) +
    totalGaps;

  let mainCursor = isRow ? padL : padT;
  let effectiveGap = gap;

  if (al.primaryAxisAlign === 'center') {
    mainCursor += (innerMain - totalContentMain) / 2;
  } else if (al.primaryAxisAlign === 'end') {
    mainCursor += innerMain - totalContentMain;
  } else if (
    al.primaryAxisAlign === 'space-between' &&
    resolvedSizes.length > 1 &&
    fillMainChildren.length === 0
  ) {
    const sumOnly = resolvedSizes.reduce(
      (acc, it) => acc + (isRow ? it.w : it.h),
      0
    );
    effectiveGap = Math.max(0, (innerMain - sumOnly) / (resolvedSizes.length - 1));
  }

  for (const { child, w, h } of resolvedSizes) {
    const childCross = isRow ? h : w;
    let crossPos = isRow ? padT : padL;

    if (al.counterAxisAlign === 'center') {
      crossPos += (innerCross - childCross) / 2;
    } else if (al.counterAxisAlign === 'end') {
      crossPos += innerCross - childCross;
    }

    if (isRow) {
      setNodeProp(child.id, {
        x: Math.round(mainCursor),
        y: Math.round(crossPos),
        width: w,
        height: h,
      });
      mainCursor += w + effectiveGap;
    } else {
      setNodeProp(child.id, {
        x: Math.round(crossPos),
        y: Math.round(mainCursor),
        width: w,
        height: h,
      });
      mainCursor += h + effectiveGap;
    }
  }

  return changed;
}

/**
 * Resolves all Auto Layout frames in the document (bottom-up for Hug, then top-down for Fill).
 */
export function runAutoLayout(doc: DesignDocument): DesignDocument {
  // Collect all auto-layout frame IDs in post-order (deepest children first)
  const postOrder: string[] = [];
  const visit = (ids: string[]) => {
    for (const id of ids) {
      const children = doc.childrenById[id];
      if (children && children.length > 0) visit(children);
      if (isAutoLayoutFrame(doc.nodes[id])) {
        postOrder.push(id);
      }
    }
  };
  visit(doc.rootIds);

  if (postOrder.length === 0) return doc;

  const nextNodes: Record<string, DesignNode> = { ...doc.nodes };
  let anyChanged = false;

  // Pass 1: Bottom-up (computes hug sizes of inner frames before outer frames)
  for (const frameId of postOrder) {
    if (layoutSingleFrame(nextNodes, doc.childrenById, frameId)) {
      anyChanged = true;
    }
  }

  // Pass 2: Top-down (propagates fill sizes from outer frames down into nested frames)
  for (let i = postOrder.length - 1; i >= 0; i--) {
    if (layoutSingleFrame(nextNodes, doc.childrenById, postOrder[i])) {
      anyChanged = true;
    }
  }

  return anyChanged ? { ...doc, nodes: nextNodes } : doc;
}

/**
 * Applies Figma-style Constraints to children when a Frame is resized from
 * (oldW, oldH) to (newW, newH). Recursively propagates to nested resized frames.
 */
export function applyConstraintsOnResize(
  doc: DesignDocument,
  parentId: string,
  oldW: number,
  oldH: number,
  newW: number,
  newH: number
): DesignDocument {
  const dw = newW - oldW;
  const dh = newH - oldH;
  if (Math.abs(dw) < 0.01 && Math.abs(dh) < 0.01) return doc;

  const parent = doc.nodes[parentId];
  if (!parent || parent.type !== 'frame') return doc;

  const childrenIds = doc.childrenById[parentId] ?? [];
  if (childrenIds.length === 0) return runAutoLayout(doc);

  const parentHasAL = isAutoLayoutFrame(parent);
  const nextNodes: Record<string, DesignNode> = { ...doc.nodes };
  let changed = false;

  const applyToChildren = (
    pid: string,
    pOldW: number,
    pOldH: number,
    pNewW: number,
    pNewH: number,
    pHasAL: boolean
  ) => {
    const cIds = doc.childrenById[pid] ?? [];
    const deltaW = pNewW - pOldW;
    const deltaH = pNewH - pOldH;

    for (const cid of cIds) {
      const child = nextNodes[cid];
      if (!child) continue;
      // Flow children inside Auto Layout are handled by runAutoLayout, not constraints
      if (pHasAL && !child.layoutAbsolute) continue;

      const hc = child.constraints?.horizontal ?? 'left';
      const vc = child.constraints?.vertical ?? 'top';

      let nx = child.x;
      let ny = child.y;
      let nw = child.width;
      let nh = child.height;

      // Horizontal constraint
      if (hc === 'right') {
        nx = child.x + deltaW;
      } else if (hc === 'left-right') {
        nw = Math.max(4, child.width + deltaW);
      } else if (hc === 'center') {
        nx = child.x + deltaW / 2;
      } else if (hc === 'scale' && pOldW > 0) {
        const ratio = pNewW / pOldW;
        nx = child.x * ratio;
        nw = Math.max(4, child.width * ratio);
      }

      // Vertical constraint
      if (vc === 'bottom') {
        ny = child.y + deltaH;
      } else if (vc === 'top-bottom') {
        nh = Math.max(4, child.height + deltaH);
      } else if (vc === 'center') {
        ny = child.y + deltaH / 2;
      } else if (vc === 'scale' && pOldH > 0) {
        const ratio = pNewH / pOldH;
        ny = child.y * ratio;
        nh = Math.max(4, child.height * ratio);
      }

      nx = Math.round(nx);
      ny = Math.round(ny);
      nw = Math.round(nw);
      nh = Math.round(nh);

      if (
        nx !== child.x ||
        ny !== child.y ||
        nw !== child.width ||
        nh !== child.height
      ) {
        const prevW = child.width;
        const prevH = child.height;
        nextNodes[cid] = { ...child, x: nx, y: ny, width: nw, height: nh };
        changed = true;

        if (child.type === 'frame' && (nw !== prevW || nh !== prevH)) {
          applyToChildren(
            cid,
            prevW,
            prevH,
            nw,
            nh,
            isAutoLayoutFrame(nextNodes[cid])
          );
        }
      }
    }
  };

  applyToChildren(parentId, oldW, oldH, newW, newH, parentHasAL);

  const updated = changed ? { ...doc, nodes: nextNodes } : doc;
  return runAutoLayout(updated);
}

/**
 * Infers whether a list of sibling nodes is laid out horizontally or vertically
 * and estimates their average gap.
 */
function inferDirectionAndGap(nodes: DesignNode[]): {
  direction: AutoLayoutDirection;
  gap: number;
  sortedIds: string[];
} {
  if (nodes.length <= 1) {
    return {
      direction: 'vertical',
      gap: 12,
      sortedIds: nodes.map((n) => n.id),
    };
  }

  const xs = nodes.map((n) => n.x + n.width / 2);
  const ys = nodes.map((n) => n.y + n.height / 2);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  const direction: AutoLayoutDirection = spanX > spanY ? 'horizontal' : 'vertical';

  const sorted = [...nodes].sort((a, b) =>
    direction === 'horizontal' ? a.x - b.x : a.y - b.y
  );

  let gapSum = 0;
  let gapCount = 0;
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const g =
      direction === 'horizontal'
        ? curr.x - (prev.x + prev.width)
        : curr.y - (prev.y + prev.height);
    if (g >= 0) {
      gapSum += g;
      gapCount++;
    }
  }

  const avgGap = gapCount > 0 ? Math.round(gapSum / gapCount) : 12;
  return {
    direction,
    gap: Math.max(0, Math.min(120, avgGap)),
    sortedIds: sorted.map((n) => n.id),
  };
}

/**
 * Figma Shift+A behavior:
 * - Single Frame selected → toggles Auto Layout on/off (inferring direction & gap).
 * - Other selection (1+ nodes) → wraps them inside a new Auto Layout Frame!
 */
export function toggleOrWrapAutoLayout(
  doc: DesignDocument,
  selectedIds: string[]
): { doc: DesignDocument; nextSelectedIds: string[]; message: string } {
  const valid = selectedIds.filter((id) => Boolean(doc.nodes[id]));
  if (valid.length === 0) {
    return { doc, nextSelectedIds: [], message: '' };
  }

  if (valid.length === 1 && doc.nodes[valid[0]].type === 'frame') {
    const frameId = valid[0];
    const frame = doc.nodes[frameId];

    if (frame.autoLayout?.enabled) {
      const nextDoc: DesignDocument = {
        ...doc,
        nodes: {
          ...doc.nodes,
          [frameId]: {
            ...frame,
            autoLayout: { ...frame.autoLayout, enabled: false },
          },
        },
      };
      return {
        doc: nextDoc,
        nextSelectedIds: [frameId],
        message: 'Auto Layout desativado.',
      };
    }

    // Enable Auto Layout on this existing Frame
    const children = (doc.childrenById[frameId] ?? [])
      .map((cid) => doc.nodes[cid])
      .filter((n): n is DesignNode => Boolean(n && n.visible && !n.layoutAbsolute));

    const { direction, gap, sortedIds } = inferDirectionAndGap(children);
    const otherIds = (doc.childrenById[frameId] ?? []).filter(
      (cid) => !sortedIds.includes(cid)
    );

    const nextDoc: DesignDocument = {
      ...doc,
      nodes: {
        ...doc.nodes,
        [frameId]: {
          ...frame,
          autoLayout: {
            ...createDefaultAutoLayout(direction),
            gap,
          },
        },
      },
      childrenById: {
        ...doc.childrenById,
        [frameId]: [...sortedIds, ...otherIds],
      },
    };

    return {
      doc: runAutoLayout(nextDoc),
      nextSelectedIds: [frameId],
      message: `Auto Layout (${direction === 'horizontal' ? 'Horizontal' : 'Vertical'}) ativado!`,
    };
  }

  // Wrap selected nodes in a new Auto Layout Frame
  const bounds = getSelectionBounds(doc, valid);
  if (!bounds) return { doc, nextSelectedIds: valid, message: '' };

  const firstParent = doc.nodes[valid[0]].parentId;
  const commonParent = valid.every((id) => doc.nodes[id].parentId === firstParent)
    ? firstParent
    : null;
  const parentAbs = commonParent
    ? getAbsolutePosition(doc, commonParent)
    : { x: 0, y: 0 };

  const nodesWithAbs = valid.map((id) => {
    const abs = getAbsoluteBounds(doc, id);
    return { ...doc.nodes[id], x: abs.x, y: abs.y };
  });
  const { direction, gap, sortedIds } = inferDirectionAndGap(nodesWithAbs);

  const pad = 16;
  const newFrame = createDesignNode(doc, 'frame', {
    name: `Auto Layout ${
      Object.values(doc.nodes).filter((n) => n.autoLayout?.enabled).length + 1
    }`,
    parentId: commonParent,
    x: Math.round(bounds.x - parentAbs.x - pad),
    y: Math.round(bounds.y - parentAbs.y - pad),
    width: Math.round(bounds.width + pad * 2),
    height: Math.round(bounds.height + pad * 2),
    fill: commonParent ? 'transparent' : '#ffffff',
    stroke: commonParent ? 'transparent' : '#e2e8f0',
    strokeWidth: commonParent ? 0 : 1,
    cornerRadius: 12,
    autoLayout: {
      ...createDefaultAutoLayout(direction),
      gap,
      paddingTop: pad,
      paddingRight: pad,
      paddingBottom: pad,
      paddingLeft: pad,
    },
    layoutSizingHorizontal: 'hug',
    layoutSizingVertical: 'hug',
  });

  let nextDoc = addNodeToDoc(doc, newFrame);
  for (const cid of sortedIds) {
    nextDoc = reparentNodeInDoc(nextDoc, cid, newFrame.id);
  }

  return {
    doc: runAutoLayout(nextDoc),
    nextSelectedIds: [newFrame.id],
    message: 'Elementos agrupados em Auto Layout!',
  };
}

/**
 * Reorders a dragged child inside an Auto Layout frame based on its drop position
 * along the frame's main axis, then re-runs Auto Layout.
 */
export function reorderChildInAutoLayout(
  doc: DesignDocument,
  parentId: string,
  childId: string,
  dropCenterWorld: { x: number; y: number }
): DesignDocument {
  const parent = doc.nodes[parentId];
  if (!parent || !isAutoLayoutFrame(parent)) return doc;

  const isRow = parent.autoLayout!.direction === 'horizontal';
  const siblings = [...(doc.childrenById[parentId] ?? [])];
  const currentIdx = siblings.indexOf(childId);
  if (currentIdx === -1) return doc;

  const others = siblings.filter((id) => id !== childId);
  let insertIdx = others.length;

  for (let i = 0; i < others.length; i++) {
    const sib = doc.nodes[others[i]];
    if (!sib || sib.layoutAbsolute) continue;
    const b = getAbsoluteBounds(doc, sib.id);
    const mid = isRow ? b.x + b.width / 2 : b.y + b.height / 2;
    const dropCoord = isRow ? dropCenterWorld.x : dropCenterWorld.y;
    if (dropCoord < mid) {
      insertIdx = i;
      break;
    }
  }

  others.splice(insertIdx, 0, childId);

  const nextDoc: DesignDocument = {
    ...doc,
    childrenById: {
      ...doc.childrenById,
      [parentId]: others,
    },
  };

  return runAutoLayout(nextDoc);
}

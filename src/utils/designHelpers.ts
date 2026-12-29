import {
  BoundingBox,
  DesignDocument,
  DesignNode,
  DesignNodeType,
  SmartGuide,
} from '../types/design';
import { generateId } from './imageHelpers';

export function isContainerType(type: DesignNodeType): boolean {
  return type === 'frame' || type === 'group';
}

export function getChildrenIds(doc: DesignDocument, parentId: string | null): string[] {
  if (parentId === null) return doc.rootIds;
  return doc.childrenById[parentId] ?? [];
}

export function getAbsolutePosition(
  doc: DesignDocument,
  nodeId: string
): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let current: DesignNode | undefined = doc.nodes[nodeId];
  const visited = new Set<string>();
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    x += current.x;
    y += current.y;
    current = current.parentId ? doc.nodes[current.parentId] : undefined;
  }
  return { x, y };
}

export function getAbsoluteBounds(
  doc: DesignDocument,
  nodeId: string
): BoundingBox {
  const node = doc.nodes[nodeId];
  if (!node) return { x: 0, y: 0, width: 0, height: 0 };
  const pos = getAbsolutePosition(doc, nodeId);
  return {
    x: pos.x,
    y: pos.y,
    width: node.width,
    height: node.height,
  };
}

export function getSelectionBounds(
  doc: DesignDocument,
  ids: Iterable<string>
): BoundingBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let count = 0;

  for (const id of ids) {
    if (!doc.nodes[id]) continue;
    const b = getAbsoluteBounds(doc, id);
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
    count++;
  }

  if (count === 0) return null;
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function getDescendantIds(doc: DesignDocument, nodeId: string): string[] {
  const result: string[] = [];
  const stack = [...(doc.childrenById[nodeId] ?? [])];
  while (stack.length > 0) {
    const id = stack.pop()!;
    result.push(id);
    const children = doc.childrenById[id];
    if (children && children.length > 0) {
      stack.push(...children);
    }
  }
  return result;
}

export function isAncestorOf(
  doc: DesignDocument,
  ancestorId: string,
  nodeId: string
): boolean {
  let cur = doc.nodes[nodeId]?.parentId ?? null;
  const visited = new Set<string>();
  while (cur && !visited.has(cur)) {
    if (cur === ancestorId) return true;
    visited.add(cur);
    cur = doc.nodes[cur]?.parentId ?? null;
  }
  return false;
}

export function getTopLevelFrames(doc: DesignDocument): DesignNode[] {
  return doc.rootIds
    .map((id) => doc.nodes[id])
    .filter((n): n is DesignNode => Boolean(n && n.type === 'frame'));
}

export function getNextNodeName(doc: DesignDocument, type: DesignNodeType): string {
  const labels: Record<DesignNodeType, string> = {
    frame: 'Frame',
    rectangle: 'Retângulo',
    ellipse: 'Elipse',
    line: 'Linha',
    arrow: 'Seta',
    polygon: 'Polígono',
    star: 'Estrela',
    vector: 'Vetor',
    text: 'Texto',
    image: 'Imagem',
    group: 'Grupo',
  };
  const count =
    Object.values(doc.nodes).filter((n) => n.type === type).length + 1;
  return `${labels[type]} ${count}`;
}

export function createDesignNode(
  doc: DesignDocument,
  type: DesignNodeType,
  overrides: Partial<DesignNode> = {}
): DesignNode {
  const base: DesignNode = {
    id: generateId('dn'),
    type,
    name: overrides.name ?? getNextNodeName(doc, type),
    parentId: null,
    x: 0,
    y: 0,
    width: 160,
    height: 100,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fill: '#6366f1',
    stroke: 'transparent',
    strokeWidth: 0,
    strokeStyle: 'solid',
    cornerRadius: 0,
    clipContent: false,
  };

  if (type === 'frame') {
    base.width = 393;
    base.height = 852;
    base.fill = '#ffffff';
    base.stroke = '#e2e8f0';
    base.strokeWidth = 1;
    base.clipContent = true;
    base.cornerRadius = 0;
  } else if (type === 'rectangle') {
    base.fill = '#6366f1';
    base.cornerRadius = 8;
  } else if (type === 'ellipse') {
    base.width = 120;
    base.height = 120;
    base.fill = '#8b5cf6';
  } else if (type === 'line' || type === 'arrow') {
    base.width = 180;
    base.height = 2;
    base.fill = 'transparent';
    base.stroke = '#e2e8f0';
    base.strokeWidth = 2.5;
  } else if (type === 'polygon') {
    base.width = 120;
    base.height = 120;
    base.fill = '#10b981';
    base.sides = 3;
  } else if (type === 'star') {
    base.width = 120;
    base.height = 120;
    base.fill = '#f59e0b';
    base.starPoints = 5;
    base.starInnerRadius = 0.42;
  } else if (type === 'vector') {
    base.width = 160;
    base.height = 120;
    base.fill = 'transparent';
    base.stroke = '#818cf8';
    base.strokeWidth = 2.5;
  } else if (type === 'text') {
    base.width = 220;
    base.height = 40;
    base.fill = '#0f172a';
    base.text = 'Texto';
    base.fontSize = 20;
    base.fontWeight = 600;
    base.fontFamily = 'Inter, system-ui, sans-serif';
    base.textAlign = 'left';
    base.lineHeight = 1.3;
    base.letterSpacing = 0;
  } else if (type === 'image') {
    base.width = 240;
    base.height = 180;
    base.fill = '#1e293b';
    base.cornerRadius = 8;
    base.imageFit = 'cover';
  } else if (type === 'group') {
    base.fill = 'transparent';
  }

  return { ...base, ...overrides };
}

export function addNodeToDoc(
  doc: DesignDocument,
  node: DesignNode
): DesignDocument {
  const nextNodes = { ...doc.nodes, [node.id]: node };
  const nextChildrenById = { ...doc.childrenById };
  let nextRootIds = doc.rootIds;

  if (node.parentId === null) {
    nextRootIds = [...doc.rootIds, node.id];
  } else {
    const siblings = nextChildrenById[node.parentId] ?? [];
    nextChildrenById[node.parentId] = [...siblings, node.id];
  }

  if (isContainerType(node.type) && !nextChildrenById[node.id]) {
    nextChildrenById[node.id] = [];
  }

  return {
    ...doc,
    nodes: nextNodes,
    rootIds: nextRootIds,
    childrenById: nextChildrenById,
  };
}

export function updateNodesInDoc(
  doc: DesignDocument,
  patches: Record<string, Partial<DesignNode>>
): DesignDocument {
  let changed = false;
  const nextNodes = { ...doc.nodes };
  for (const [id, patch] of Object.entries(patches)) {
    const existing = nextNodes[id];
    if (!existing) continue;
    nextNodes[id] = { ...existing, ...patch };
    changed = true;
  }
  return changed ? { ...doc, nodes: nextNodes } : doc;
}

export function deleteNodesFromDoc(
  doc: DesignDocument,
  idsToDelete: Iterable<string>
): DesignDocument {
  const removeSet = new Set<string>();
  for (const id of idsToDelete) {
    if (!doc.nodes[id]) continue;
    removeSet.add(id);
    for (const desc of getDescendantIds(doc, id)) {
      removeSet.add(desc);
    }
  }
  if (removeSet.size === 0) return doc;

  const nextNodes: Record<string, DesignNode> = {};
  for (const [id, node] of Object.entries(doc.nodes)) {
    if (!removeSet.has(id)) nextNodes[id] = node;
  }

  const nextRootIds = doc.rootIds.filter((id) => !removeSet.has(id));
  const nextChildrenById: Record<string, string[]> = {};
  for (const [pid, children] of Object.entries(doc.childrenById)) {
    if (removeSet.has(pid)) continue;
    nextChildrenById[pid] = children.filter((cid) => !removeSet.has(cid));
  }

  return {
    ...doc,
    nodes: nextNodes,
    rootIds: nextRootIds,
    childrenById: nextChildrenById,
  };
}

export function duplicateNodesInDoc(
  doc: DesignDocument,
  ids: string[],
  offsetX = 24,
  offsetY = 24
): { doc: DesignDocument; newIds: string[] } {
  // Filter out nodes whose ancestor is also in ids
  const idSet = new Set(ids);
  const topIds = ids.filter((id) => {
    let cur = doc.nodes[id]?.parentId ?? null;
    while (cur) {
      if (idSet.has(cur)) return false;
      cur = doc.nodes[cur]?.parentId ?? null;
    }
    return Boolean(doc.nodes[id]);
  });

  let nextDoc = doc;
  const newIds: string[] = [];

  const cloneSubtree = (
    sourceId: string,
    targetParentId: string | null,
    isRootClone: boolean
  ): string => {
    const src = nextDoc.nodes[sourceId];
    const newId = generateId('dn');
    const cloned: DesignNode = {
      ...src,
      id: newId,
      parentId: targetParentId,
      name: isRootClone ? `${src.name} cópia` : src.name,
      x: isRootClone ? src.x + offsetX : src.x,
      y: isRootClone ? src.y + offsetY : src.y,
      shadow: src.shadow ? { ...src.shadow } : undefined,
    };
    nextDoc = addNodeToDoc(nextDoc, cloned);

    const children = doc.childrenById[sourceId] ?? [];
    for (const cid of children) {
      cloneSubtree(cid, newId, false);
    }
    return newId;
  };

  for (const id of topIds) {
    const parentId = doc.nodes[id].parentId;
    const clonedId = cloneSubtree(id, parentId, true);
    newIds.push(clonedId);
  }

  return { doc: nextDoc, newIds };
}

export function reparentNodeInDoc(
  doc: DesignDocument,
  nodeId: string,
  newParentId: string | null
): DesignDocument {
  const node = doc.nodes[nodeId];
  if (!node) return doc;
  if (node.parentId === newParentId) return doc;
  if (newParentId === nodeId) return doc;
  if (newParentId && isAncestorOf(doc, nodeId, newParentId)) return doc;

  const absPos = getAbsolutePosition(doc, nodeId);
  const newParentAbs = newParentId
    ? getAbsolutePosition(doc, newParentId)
    : { x: 0, y: 0 };

  const nextRootIds =
    node.parentId === null
      ? doc.rootIds.filter((id) => id !== nodeId)
      : [...doc.rootIds];

  const nextChildrenById: Record<string, string[]> = { ...doc.childrenById };
  if (node.parentId !== null) {
    nextChildrenById[node.parentId] = (
      nextChildrenById[node.parentId] ?? []
    ).filter((id) => id !== nodeId);
  }

  if (newParentId === null) {
    nextRootIds.push(nodeId);
  } else {
    nextChildrenById[newParentId] = [
      ...(nextChildrenById[newParentId] ?? []),
      nodeId,
    ];
  }

  const nextNodes: Record<string, DesignNode> = {
    ...doc.nodes,
    [nodeId]: {
      ...node,
      parentId: newParentId,
      x: Math.round(absPos.x - newParentAbs.x),
      y: Math.round(absPos.y - newParentAbs.y),
    },
  };

  return {
    ...doc,
    nodes: nextNodes,
    rootIds: nextRootIds,
    childrenById: nextChildrenById,
  };
}

/**
 * Finds the topmost visible unlocked Frame that contains the given world point,
 * excluding any node in `excludeIds` (and their descendants).
 */
export function findContainingFrame(
  doc: DesignDocument,
  worldPoint: { x: number; y: number },
  excludeIds: Set<string> = new Set()
): DesignNode | null {
  const candidates: DesignNode[] = [];

  const visit = (ids: string[]) => {
    for (const id of ids) {
      if (excludeIds.has(id)) continue;
      const node = doc.nodes[id];
      if (!node || !node.visible) continue;
      if (node.type === 'frame') {
        const b = getAbsoluteBounds(doc, id);
        if (
          worldPoint.x >= b.x &&
          worldPoint.x <= b.x + b.width &&
          worldPoint.y >= b.y &&
          worldPoint.y <= b.y + b.height
        ) {
          candidates.push(node);
        }
      }
      const children = doc.childrenById[id];
      if (children && children.length > 0) {
        visit(children);
      }
    }
  };

  visit(doc.rootIds);
  // Last in paint order = topmost / deepest frame
  return candidates.length > 0 ? candidates[candidates.length - 1] : null;
}

export function reorderNodeZIndex(
  doc: DesignDocument,
  nodeId: string,
  direction: 'front' | 'back' | 'forward' | 'backward'
): DesignDocument {
  const node = doc.nodes[nodeId];
  if (!node) return doc;

  const list =
    node.parentId === null
      ? [...doc.rootIds]
      : [...(doc.childrenById[node.parentId] ?? [])];
  const idx = list.indexOf(nodeId);
  if (idx === -1) return doc;

  list.splice(idx, 1);
  if (direction === 'front') list.push(nodeId);
  else if (direction === 'back') list.unshift(nodeId);
  else if (direction === 'forward') list.splice(Math.min(list.length, idx + 1), 0, nodeId);
  else if (direction === 'backward') list.splice(Math.max(0, idx - 1), 0, nodeId);

  if (node.parentId === null) {
    return { ...doc, rootIds: list };
  }
  return {
    ...doc,
    childrenById: {
      ...doc.childrenById,
      [node.parentId]: list,
    },
  };
}

export function groupNodesInDoc(
  doc: DesignDocument,
  ids: string[]
): { doc: DesignDocument; groupId: string | null } {
  const validIds = ids.filter((id) => Boolean(doc.nodes[id]));
  if (validIds.length < 2) return { doc, groupId: null };

  const bounds = getSelectionBounds(doc, validIds);
  if (!bounds) return { doc, groupId: null };

  // Use common parent if all share the same parent, otherwise root
  const firstParent = doc.nodes[validIds[0]].parentId;
  const commonParent = validIds.every(
    (id) => doc.nodes[id].parentId === firstParent
  )
    ? firstParent
    : null;

  const parentAbs = commonParent
    ? getAbsolutePosition(doc, commonParent)
    : { x: 0, y: 0 };

  const groupNode = createDesignNode(doc, 'group', {
    parentId: commonParent,
    x: Math.round(bounds.x - parentAbs.x),
    y: Math.round(bounds.y - parentAbs.y),
    width: Math.max(1, Math.round(bounds.width)),
    height: Math.max(1, Math.round(bounds.height)),
  });

  let nextDoc = addNodeToDoc(doc, groupNode);
  for (const id of validIds) {
    nextDoc = reparentNodeInDoc(nextDoc, id, groupNode.id);
  }

  return { doc: nextDoc, groupId: groupNode.id };
}

export function ungroupNodeInDoc(
  doc: DesignDocument,
  groupId: string
): { doc: DesignDocument; releasedIds: string[] } {
  const group = doc.nodes[groupId];
  if (!group || group.type !== 'group') return { doc, releasedIds: [] };

  const children = [...(doc.childrenById[groupId] ?? [])];
  let nextDoc = doc;
  for (const cid of children) {
    nextDoc = reparentNodeInDoc(nextDoc, cid, group.parentId);
  }
  nextDoc = deleteNodesFromDoc(nextDoc, [groupId]);
  return { doc: nextDoc, releasedIds: children };
}

export function alignSelectedNodes(
  doc: DesignDocument,
  ids: string[],
  align: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom'
): DesignDocument {
  const valid = ids.filter((id) => Boolean(doc.nodes[id]));
  if (valid.length === 0) return doc;

  // If 1 node selected and has a parent frame, align relative to parent frame!
  let refBounds: BoundingBox | null = null;
  if (valid.length === 1) {
    const parentId = doc.nodes[valid[0]].parentId;
    if (!parentId) return doc;
    refBounds = getAbsoluteBounds(doc, parentId);
  } else {
    refBounds = getSelectionBounds(doc, valid);
  }
  if (!refBounds) return doc;

  const patches: Record<string, Partial<DesignNode>> = {};
  for (const id of valid) {
    const node = doc.nodes[id];
    const abs = getAbsoluteBounds(doc, id);
    let dx = 0;
    let dy = 0;
    if (align === 'left') dx = refBounds.x - abs.x;
    else if (align === 'centerH')
      dx = refBounds.x + refBounds.width / 2 - (abs.x + abs.width / 2);
    else if (align === 'right')
      dx = refBounds.x + refBounds.width - (abs.x + abs.width);
    else if (align === 'top') dy = refBounds.y - abs.y;
    else if (align === 'centerV')
      dy = refBounds.y + refBounds.height / 2 - (abs.y + abs.height / 2);
    else if (align === 'bottom')
      dy = refBounds.y + refBounds.height - (abs.y + abs.height);

    patches[id] = {
      x: Math.round(node.x + dx),
      y: Math.round(node.y + dy),
    };
  }

  return updateNodesInDoc(doc, patches);
}

export function distributeSelectedNodes(
  doc: DesignDocument,
  ids: string[],
  axis: 'horizontal' | 'vertical'
): DesignDocument {
  const valid = ids.filter((id) => Boolean(doc.nodes[id]));
  if (valid.length < 3) return doc;

  const items = valid.map((id) => ({
    id,
    node: doc.nodes[id],
    abs: getAbsoluteBounds(doc, id),
  }));

  if (axis === 'horizontal') {
    items.sort((a, b) => a.abs.x - b.abs.x);
    const totalSpan =
      items[items.length - 1].abs.x +
      items[items.length - 1].abs.width -
      items[0].abs.x;
    const sumWidths = items.reduce((acc, it) => acc + it.abs.width, 0);
    const gap = (totalSpan - sumWidths) / (items.length - 1);

    let cursor = items[0].abs.x;
    const patches: Record<string, Partial<DesignNode>> = {};
    for (const item of items) {
      const dx = cursor - item.abs.x;
      patches[item.id] = { x: Math.round(item.node.x + dx) };
      cursor += item.abs.width + gap;
    }
    return updateNodesInDoc(doc, patches);
  } else {
    items.sort((a, b) => a.abs.y - b.abs.y);
    const totalSpan =
      items[items.length - 1].abs.y +
      items[items.length - 1].abs.height -
      items[0].abs.y;
    const sumHeights = items.reduce((acc, it) => acc + it.abs.height, 0);
    const gap = (totalSpan - sumHeights) / (items.length - 1);

    let cursor = items[0].abs.y;
    const patches: Record<string, Partial<DesignNode>> = {};
    for (const item of items) {
      const dy = cursor - item.abs.y;
      patches[item.id] = { y: Math.round(item.node.y + dy) };
      cursor += item.abs.height + gap;
    }
    return updateNodesInDoc(doc, patches);
  }
}

/**
 * Computes Figma-style smart guides and snap deltas when moving a bounding box.
 */
export function computeSmartGuides(
  doc: DesignDocument,
  movingIds: Set<string>,
  proposed: BoundingBox,
  threshold = 6
): { dx: number; dy: number; guides: SmartGuide[] } {
  // Collect target boxes: siblings + parent frame + top-level frames
  const targetBoxes: BoundingBox[] = [];
  const excluded = new Set<string>(movingIds);
  for (const id of movingIds) {
    for (const d of getDescendantIds(doc, id)) excluded.add(d);
  }

  for (const node of Object.values(doc.nodes)) {
    if (!node.visible || excluded.has(node.id)) continue;
    targetBoxes.push(getAbsoluteBounds(doc, node.id));
  }

  const pLeft = proposed.x;
  const pCenterX = proposed.x + proposed.width / 2;
  const pRight = proposed.x + proposed.width;

  const pTop = proposed.y;
  const pCenterY = proposed.y + proposed.height / 2;
  const pBottom = proposed.y + proposed.height;

  let bestDx = 0;
  let bestDistX = threshold + 0.001;
  let bestGuideX: SmartGuide | null = null;

  let bestDy = 0;
  let bestDistY = threshold + 0.001;
  let bestGuideY: SmartGuide | null = null;

  for (const tb of targetBoxes) {
    const tLeft = tb.x;
    const tCenterX = tb.x + tb.width / 2;
    const tRight = tb.x + tb.width;

    const xPairs: [number, number, 'edge' | 'center'][] = [
      [pLeft, tLeft, 'edge'],
      [pLeft, tRight, 'edge'],
      [pRight, tLeft, 'edge'],
      [pRight, tRight, 'edge'],
      [pCenterX, tCenterX, 'center'],
    ];

    for (const [srcVal, tgtVal, kind] of xPairs) {
      const diff = tgtVal - srcVal;
      const dist = Math.abs(diff);
      if (dist < bestDistX) {
        bestDistX = dist;
        bestDx = diff;
        bestGuideX = {
          orientation: 'vertical',
          position: tgtVal,
          start: Math.min(pTop, tb.y) - 16,
          end: Math.max(pBottom, tb.y + tb.height) + 16,
          kind,
        };
      }
    }

    const tTop = tb.y;
    const tCenterY = tb.y + tb.height / 2;
    const tBottom = tb.y + tb.height;

    const yPairs: [number, number, 'edge' | 'center'][] = [
      [pTop, tTop, 'edge'],
      [pTop, tBottom, 'edge'],
      [pBottom, tTop, 'edge'],
      [pBottom, tBottom, 'edge'],
      [pCenterY, tCenterY, 'center'],
    ];

    for (const [srcVal, tgtVal, kind] of yPairs) {
      const diff = tgtVal - srcVal;
      const dist = Math.abs(diff);
      if (dist < bestDistY) {
        bestDistY = dist;
        bestDy = diff;
        bestGuideY = {
          orientation: 'horizontal',
          position: tgtVal,
          start: Math.min(pLeft, tb.x) - 16,
          end: Math.max(pRight, tb.x + tb.width) + 16,
          kind,
        };
      }
    }
  }

  const guides: SmartGuide[] = [];
  if (bestGuideX) guides.push(bestGuideX);
  if (bestGuideY) guides.push(bestGuideY);

  return {
    dx: bestGuideX ? bestDx : 0,
    dy: bestGuideY ? bestDy : 0,
    guides,
  };
}

export function getPolygonPoints(
  width: number,
  height: number,
  sides = 3
): { x: number; y: number }[] {
  const n = Math.max(3, Math.round(sides));
  const cx = width / 2;
  const cy = height / 2;
  const rx = width / 2;
  const ry = height / 2;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const angle = (i * 2 * Math.PI) / n - Math.PI / 2;
    pts.push({
      x: cx + rx * Math.cos(angle),
      y: cy + ry * Math.sin(angle),
    });
  }
  return pts;
}

export function getStarPoints(
  width: number,
  height: number,
  points = 5,
  innerRatio = 0.42
): { x: number; y: number }[] {
  const n = Math.max(3, Math.round(points));
  const cx = width / 2;
  const cy = height / 2;
  const rx = width / 2;
  const ry = height / 2;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < n * 2; i++) {
    const isOuter = i % 2 === 0;
    const rFactor = isOuter ? 1 : innerRatio;
    const angle = (i * Math.PI) / n - Math.PI / 2;
    pts.push({
      x: cx + rx * rFactor * Math.cos(angle),
      y: cy + ry * rFactor * Math.sin(angle),
    });
  }
  return pts;
}

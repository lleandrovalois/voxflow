import {
  DesignDocument,
  DesignNode,
  DesignToken,
} from '../types/design';
import {
  addNodeToDoc,
  createDesignNode,
  deleteNodesFromDoc,
  getAbsolutePosition,
  getDescendantIds,
  getSelectionBounds,
  reparentNodeInDoc,
} from './designHelpers';
import { generateId } from './imageHelpers';

const SYNCABLE_PROPS: (keyof DesignNode)[] = [
  'fill',
  'stroke',
  'strokeWidth',
  'strokeStyle',
  'cornerRadius',
  'opacity',
  'clipContent',
  'shadow',
  'sides',
  'starPoints',
  'starInnerRadius',
  'vector',
  'text',
  'fontSize',
  'fontWeight',
  'fontFamily',
  'textAlign',
  'lineHeight',
  'letterSpacing',
  'imageDataUrl',
  'imageFit',
  'autoLayout',
  'layoutSizingHorizontal',
  'layoutSizingVertical',
  'layoutAbsolute',
  'constraints',
  'tokenBindings',
];

export function getMainComponents(doc: DesignDocument): DesignNode[] {
  return Object.values(doc.nodes).filter((n) => n.isComponent);
}

export function getVariantsForComponent(
  doc: DesignDocument,
  componentId: string
): DesignNode[] {
  const main = doc.nodes[componentId];
  if (!main) return [];
  if (!main.componentSetId) return [main];
  return Object.values(doc.nodes).filter(
    (n) => n.isComponent && n.componentSetId === main.componentSetId
  );
}

export function findOwningInstance(
  doc: DesignDocument,
  nodeId: string
): DesignNode | null {
  let cur: DesignNode | undefined = doc.nodes[nodeId];
  const visited = new Set<string>();
  while (cur && !visited.has(cur.id)) {
    visited.add(cur.id);
    if (cur.componentId) return cur;
    cur = cur.parentId ? doc.nodes[cur.parentId] : undefined;
  }
  return null;
}

/**
 * Promotes a selected Frame to a Main Component, or wraps selected nodes into a new Main Component Frame.
 */
export function createComponentFromSelection(
  doc: DesignDocument,
  selectedIds: string[]
): { doc: DesignDocument; componentId: string | null; message: string } {
  const valid = selectedIds.filter((id) => Boolean(doc.nodes[id]));
  if (valid.length === 0) {
    return { doc, componentId: null, message: '' };
  }

  if (valid.length === 1 && doc.nodes[valid[0]].type === 'frame') {
    const id = valid[0];
    const node = doc.nodes[id];
    if (node.isComponent) {
      return { doc, componentId: id, message: 'Já é um Componente Principal.' };
    }
    const nextDoc: DesignDocument = {
      ...doc,
      nodes: {
        ...doc.nodes,
        [id]: {
          ...node,
          isComponent: true,
          componentId: undefined,
          variantName: node.variantName || 'Default',
        },
      },
    };
    return {
      doc: nextDoc,
      componentId: id,
      message: `Componente "${node.name}" criado!`,
    };
  }

  // Wrap selection in a new Main Component Frame
  const bounds = getSelectionBounds(doc, valid);
  if (!bounds) return { doc, componentId: null, message: '' };

  const firstParent = doc.nodes[valid[0]].parentId;
  const commonParent = valid.every((id) => doc.nodes[id].parentId === firstParent)
    ? firstParent
    : null;
  const parentAbs = commonParent
    ? getAbsolutePosition(doc, commonParent)
    : { x: 0, y: 0 };

  const compCount = getMainComponents(doc).length + 1;
  const compFrame = createDesignNode(doc, 'frame', {
    name: `Componente ${compCount}`,
    parentId: commonParent,
    x: Math.round(bounds.x - parentAbs.x),
    y: Math.round(bounds.y - parentAbs.y),
    width: Math.max(16, Math.round(bounds.width)),
    height: Math.max(16, Math.round(bounds.height)),
    fill: 'transparent',
    stroke: 'transparent',
    strokeWidth: 0,
    clipContent: false,
    isComponent: true,
    variantName: 'Default',
  });

  let nextDoc = addNodeToDoc(doc, compFrame);
  for (const id of valid) {
    nextDoc = reparentNodeInDoc(nextDoc, id, compFrame.id);
  }

  return {
    doc: nextDoc,
    componentId: compFrame.id,
    message: `Componente "${compFrame.name}" criado!`,
  };
}

/**
 * Instantiates a Main Component into a linked Instance on the canvas.
 */
export function instantiateComponent(
  doc: DesignDocument,
  componentId: string,
  pos?: { x: number; y: number },
  parentId: string | null = null
): { doc: DesignDocument; instanceId: string | null } {
  const main = doc.nodes[componentId];
  if (!main || !main.isComponent) return { doc, instanceId: null };

  let nextDoc = doc;

  const cloneNode = (
    srcId: string,
    targetParentId: string | null,
    isRoot: boolean
  ): string => {
    const src = nextDoc.nodes[srcId];
    const newId = generateId('dn');
    const cloned: DesignNode = {
      ...src,
      id: newId,
      parentId: targetParentId,
      x: isRoot ? Math.round(pos?.x ?? src.x + src.width + 48) : src.x,
      y: isRoot ? Math.round(pos?.y ?? src.y) : src.y,
      isComponent: false,
      componentSetId: undefined,
      variantName: undefined,
      componentId: isRoot ? componentId : undefined,
      sourceChildId: isRoot ? undefined : srcId,
      overrides: [],
      shadow: src.shadow ? { ...src.shadow } : undefined,
      autoLayout: src.autoLayout ? { ...src.autoLayout } : undefined,
      constraints: src.constraints ? { ...src.constraints } : undefined,
      tokenBindings: src.tokenBindings ? { ...src.tokenBindings } : undefined,
      vector: src.vector
        ? {
            ...src.vector,
            points: src.vector.points.map((p) => ({
              ...p,
              handleIn: p.handleIn ? { ...p.handleIn } : null,
              handleOut: p.handleOut ? { ...p.handleOut } : null,
            })),
          }
        : undefined,
    };
    nextDoc = addNodeToDoc(nextDoc, cloned);

    const children = doc.childrenById[srcId] ?? [];
    for (const cid of children) {
      cloneNode(cid, newId, false);
    }
    return newId;
  };

  const instanceId = cloneNode(componentId, parentId, true);
  return { doc: nextDoc, instanceId };
}

/**
 * Adds a new Variant to a Main Component (grouping both under a shared componentSetId).
 */
export function addComponentVariant(
  doc: DesignDocument,
  mainComponentId: string
): { doc: DesignDocument; variantId: string | null; message: string } {
  const main = doc.nodes[mainComponentId];
  if (!main || !main.isComponent) {
    return { doc, variantId: null, message: '' };
  }

  const setId = main.componentSetId ?? generateId('cset');
  let nextDoc: DesignDocument = {
    ...doc,
    nodes: {
      ...doc.nodes,
      [mainComponentId]: {
        ...main,
        componentSetId: setId,
        variantName: main.variantName || 'Default',
      },
    },
  };

  const existingVariants = Object.values(nextDoc.nodes).filter(
    (n) => n.isComponent && n.componentSetId === setId
  );
  const rightmost = existingVariants.reduce(
    (acc, n) => (n.x + n.width > acc.x + acc.width ? n : acc),
    main
  );
  const variantNum = existingVariants.length + 1;

  const cloneTree = (
    srcId: string,
    targetParentId: string | null,
    isRoot: boolean
  ): string => {
    const src = nextDoc.nodes[srcId];
    const newId = generateId('dn');
    const cloned: DesignNode = {
      ...src,
      id: newId,
      parentId: targetParentId,
      name: isRoot ? `${main.name}` : src.name,
      x: isRoot ? Math.round(rightmost.x + rightmost.width + 40) : src.x,
      y: isRoot ? rightmost.y : src.y,
      isComponent: isRoot,
      componentSetId: isRoot ? setId : undefined,
      variantName: isRoot ? `Variante ${variantNum}` : undefined,
      componentId: undefined,
      sourceChildId: undefined,
      overrides: undefined,
      shadow: src.shadow ? { ...src.shadow } : undefined,
      autoLayout: src.autoLayout ? { ...src.autoLayout } : undefined,
      constraints: src.constraints ? { ...src.constraints } : undefined,
      tokenBindings: src.tokenBindings ? { ...src.tokenBindings } : undefined,
    };
    nextDoc = addNodeToDoc(nextDoc, cloned);

    const children = doc.childrenById[srcId] ?? [];
    for (const cid of children) {
      cloneTree(cid, newId, false);
    }
    return newId;
  };

  const variantId = cloneTree(mainComponentId, main.parentId, true);
  return {
    doc: nextDoc,
    variantId,
    message: `Variante ${variantNum} criada!`,
  };
}

/**
 * Swaps an Instance to a different Variant (or another Main Component), keeping position & parent.
 */
export function swapInstanceVariant(
  doc: DesignDocument,
  instanceId: string,
  targetComponentId: string
): { doc: DesignDocument; newInstanceId: string | null } {
  const inst = doc.nodes[instanceId];
  const targetComp = doc.nodes[targetComponentId];
  if (!inst || !inst.componentId || !targetComp || !targetComp.isComponent) {
    return { doc, newInstanceId: null };
  }

  const pos = { x: inst.x, y: inst.y };
  const parentId = inst.parentId;
  const withoutOld = deleteNodesFromDoc(doc, [instanceId]);
  const { doc: nextDoc, instanceId: newInstanceId } = instantiateComponent(
    withoutOld,
    targetComponentId,
    pos,
    parentId
  );
  return { doc: nextDoc, newInstanceId };
}

/**
 * Detaches an Instance so it becomes an independent Frame.
 */
export function detachInstance(
  doc: DesignDocument,
  instanceId: string
): DesignDocument {
  const inst = doc.nodes[instanceId];
  if (!inst || !inst.componentId) return doc;

  const desc = getDescendantIds(doc, instanceId);
  const nextNodes: Record<string, DesignNode> = {
    ...doc.nodes,
    [instanceId]: {
      ...inst,
      componentId: undefined,
      overrides: undefined,
    },
  };

  for (const cid of desc) {
    const child = nextNodes[cid];
    if (child) {
      nextNodes[cid] = {
        ...child,
        sourceChildId: undefined,
        overrides: undefined,
      };
    }
  }

  return { ...doc, nodes: nextNodes };
}

/**
 * Resets all local overrides on an Instance by re-instantiating from its Main Component.
 */
export function resetInstanceOverrides(
  doc: DesignDocument,
  instanceId: string
): { doc: DesignDocument; newInstanceId: string | null } {
  const inst = doc.nodes[instanceId];
  if (!inst || !inst.componentId) return { doc, newInstanceId: null };
  return swapInstanceVariant(doc, instanceId, inst.componentId);
}

/**
 * Propagates visual & layout updates from all Main Components to their linked Instances,
 * preserving properties listed in `node.overrides`.
 */
export function syncAllInstancesFromComponents(
  doc: DesignDocument
): DesignDocument {
  const instances = Object.values(doc.nodes).filter((n) =>
    Boolean(n.componentId && doc.nodes[n.componentId]?.isComponent)
  );
  if (instances.length === 0) return doc;

  const nextNodes: Record<string, DesignNode> = { ...doc.nodes };
  let changed = false;

  const syncPair = (
    mainNode: DesignNode,
    instNode: DesignNode,
    isRootInstance: boolean
  ) => {
    const overrideSet = new Set(instNode.overrides ?? []);
    const patch: Partial<DesignNode> = {};
    let localDiff = false;

    for (const prop of SYNCABLE_PROPS) {
      if (overrideSet.has(prop)) continue;
      const mv = mainNode[prop];
      const iv = instNode[prop];
      if (JSON.stringify(mv) !== JSON.stringify(iv)) {
        (patch as Record<string, unknown>)[prop] = mv;
        localDiff = true;
      }
    }

    if (!isRootInstance) {
      if (!overrideSet.has('x') && mainNode.x !== instNode.x) {
        patch.x = mainNode.x;
        localDiff = true;
      }
      if (!overrideSet.has('y') && mainNode.y !== instNode.y) {
        patch.y = mainNode.y;
        localDiff = true;
      }
      if (!overrideSet.has('width') && mainNode.width !== instNode.width) {
        patch.width = mainNode.width;
        localDiff = true;
      }
      if (!overrideSet.has('height') && mainNode.height !== instNode.height) {
        patch.height = mainNode.height;
        localDiff = true;
      }
      if (mainNode.visible !== instNode.visible) {
        patch.visible = mainNode.visible;
        localDiff = true;
      }
    }

    if (localDiff) {
      nextNodes[instNode.id] = { ...instNode, ...patch };
      changed = true;
    }
  };

  for (const inst of instances) {
    const main = nextNodes[inst.componentId!];
    if (!main) continue;
    syncPair(main, inst, true);

    const descIds = getDescendantIds(doc, inst.id);
    for (const did of descIds) {
      const childInst = nextNodes[did];
      if (!childInst?.sourceChildId) continue;
      const childMain = nextNodes[childInst.sourceChildId];
      if (childMain) {
        syncPair(childMain, childInst, false);
      }
    }
  }

  return changed ? { ...doc, nodes: nextNodes } : doc;
}

/**
 * Resolves all Design Token bindings (`fill`, `stroke`, `cornerRadius`, `fontSize`, `gap`)
 * across every node in the document.
 */
export function applyTokensToDocument(doc: DesignDocument): DesignDocument {
  const tokens = doc.tokens ?? [];
  if (tokens.length === 0) return doc;

  const byId = new Map<string, DesignToken>();
  tokens.forEach((t) => byId.set(t.id, t));

  const nextNodes: Record<string, DesignNode> = { ...doc.nodes };
  let changed = false;

  for (const node of Object.values(doc.nodes)) {
    const b = node.tokenBindings;
    if (!b) continue;
    const patch: Partial<DesignNode> = {};
    let nodeDiff = false;

    if (b.fill) {
      const t = byId.get(b.fill);
      if (t && t.type === 'color' && typeof t.value === 'string' && node.fill !== t.value) {
        patch.fill = t.value;
        nodeDiff = true;
      }
    }
    if (b.stroke) {
      const t = byId.get(b.stroke);
      if (t && t.type === 'color' && typeof t.value === 'string' && node.stroke !== t.value) {
        patch.stroke = t.value;
        nodeDiff = true;
      }
    }
    if (b.cornerRadius) {
      const t = byId.get(b.cornerRadius);
      if (t && t.type === 'number' && typeof t.value === 'number' && node.cornerRadius !== t.value) {
        patch.cornerRadius = Math.max(0, t.value);
        nodeDiff = true;
      }
    }
    if (b.fontSize && node.type === 'text') {
      const t = byId.get(b.fontSize);
      if (t && t.type === 'number' && typeof t.value === 'number' && node.fontSize !== t.value) {
        patch.fontSize = Math.max(8, t.value);
        nodeDiff = true;
      }
    }
    if (b.gap && node.autoLayout?.enabled) {
      const t = byId.get(b.gap);
      if (t && t.type === 'number' && typeof t.value === 'number' && node.autoLayout.gap !== t.value) {
        patch.autoLayout = { ...node.autoLayout, gap: Math.max(0, t.value) };
        nodeDiff = true;
      }
    }

    if (nodeDiff) {
      nextNodes[node.id] = { ...node, ...patch };
      changed = true;
    }
  }

  return changed ? { ...doc, nodes: nextNodes } : doc;
}

export function createStarterTokens(): DesignToken[] {
  return [
    { id: generateId('tok'), name: 'brand/primary', type: 'color', value: '#6366f1' },
    { id: generateId('tok'), name: 'brand/accent', type: 'color', value: '#8b5cf6' },
    { id: generateId('tok'), name: 'surface/card', type: 'color', value: '#ffffff' },
    { id: generateId('tok'), name: 'text/primary', type: 'color', value: '#0f172a' },
    { id: generateId('tok'), name: 'status/success', type: 'color', value: '#10b981' },
    { id: generateId('tok'), name: 'status/danger', type: 'color', value: '#ef4444' },
    { id: generateId('tok'), name: 'radius/md', type: 'number', value: 12 },
    { id: generateId('tok'), name: 'space/md', type: 'number', value: 16 },
  ];
}

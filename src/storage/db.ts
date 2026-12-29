import {
  COMMENT_CATEGORY_CONFIG,
  ProtoProject,
  STATUS_CONFIG,
} from '../types/project';

const DB_NAME = 'protoflow_db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function listProjects(): Promise<ProtoProject[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const projects = (req.result as ProtoProject[]).sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      resolve(projects);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveProject(project: ProtoProject): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({
      ...project,
      updatedAt: new Date().toISOString(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteProject(projectId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(projectId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function exportProjectToJson(project: ProtoProject): void {
  const payload = {
    format: 'protoflow-project',
    version: 1,
    exportedAt: new Date().toISOString(),
    project,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const safeName = project.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/(^-|-$)/g, '');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName || 'projeto'}.protoflow.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseImportedProjectJson(rawText: string): ProtoProject {
  const parsed = JSON.parse(rawText);
  const candidate = parsed?.project ?? parsed;
  if (
    !candidate ||
    typeof candidate.name !== 'string' ||
    !Array.isArray(candidate.screens) ||
    !Array.isArray(candidate.edges)
  ) {
    throw new Error(
      'Arquivo inválido. Selecione um arquivo .protoflow.json exportado pelo ProtoFlow.'
    );
  }
  return {
    ...candidate,
    id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    updatedAt: new Date().toISOString(),
  };
}

export function buildHomologationMarkdown(project: ProtoProject): string {
  const total = project.screens.length;
  const approved = project.screens.filter((s) => s.status === 'approved').length;
  const inReview = project.screens.filter((s) => s.status === 'in_review').length;
  const changes = project.screens.filter(
    (s) => s.status === 'changes_requested'
  ).length;
  const pending = project.screens.filter((s) => s.status === 'pending').length;

  const lines: string[] = [
    `# Ata de Homologação — ${project.name}`,
    '',
    project.description ? `> ${project.description}` : '',
    `Data: ${new Date().toLocaleString('pt-BR')}`,
    '',
    '## Resumo Geral',
    `- **Total de telas:** ${total}`,
    `- **Aprovadas:** ${approved}`,
    `- **Em revisão:** ${inReview}`,
    `- **Ajuste solicitado:** ${changes}`,
    `- **Pendentes:** ${pending}`,
    '',
    '## Detalhamento por Tela',
    '',
  ];

  project.screens.forEach((screen, idx) => {
    const st = STATUS_CONFIG[screen.status].label;
    lines.push(`### ${idx + 1}. ${screen.title} — [${st}]`);
    if (screen.description) {
      lines.push(screen.description);
    }

    const outgoing = project.edges.filter((e) => e.sourceScreenId === screen.id);
    if (outgoing.length > 0) {
      lines.push('**Fluxos de saída:**');
      outgoing.forEach((edge) => {
        const target = project.screens.find((s) => s.id === edge.targetScreenId);
        lines.push(
          `- ${edge.label || 'Navegar'} → **${target?.title || 'Tela removida'}**`
        );
      });
    }

    if (screen.comments.length > 0) {
      lines.push('**Comentários / Pins de homologação:**');
      screen.comments.forEach((c, cIdx) => {
        const cat = COMMENT_CATEGORY_CONFIG[c.category].label;
        const resolvedTag = c.resolved ? ' ✅ (Resolvido)' : '';
        lines.push(
          `${cIdx + 1}. [${cat}] **${c.author || 'Stakeholder'}**: ${c.text}${resolvedTag}`
        );
      });
    }
    lines.push('');
  });

  return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');
}

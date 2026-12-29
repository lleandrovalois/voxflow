import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CommentPin,
  CompanyInfo,
  FlowEdge,
  HomologationStatus,
  ProtoProject,
  ScreenNode,
} from './types/project';
import {
  buildHomologationMarkdown,
  deleteProject,
  exportProjectToJson,
  listProjects,
  loadDefaultCompany,
  parseImportedProjectJson,
  saveDefaultCompany,
  saveProject,
} from './storage/db';
import { createDemoProject } from './utils/demoProject';
import { generateId, readImageFile } from './utils/imageHelpers';
import { autoLayoutScreens, CARD_WIDTH } from './utils/layout';
import { HeaderBar } from './components/HeaderBar';
import { FlowCanvas } from './components/FlowCanvas';
import { ScreenEditorModal } from './components/ScreenEditorModal';
import { PresentationMode } from './components/PresentationMode';
import { ProjectManagerModal } from './components/ProjectManagerModal';
import { ExportPdfModal } from './components/ExportPdfModal';
import { CompanySettingsModal } from './components/CompanySettingsModal';

/**
 * Keeps hotspot-backed FlowEdges automatically synchronized whenever a screen's hotspots change.
 */
function syncHotspotEdges(
  existingEdges: FlowEdge[],
  updatedScreen: ScreenNode
): FlowEdge[] {
  const validHotspotIds = new Set(updatedScreen.hotspots.map((h) => h.id));

  // Keep edges from other screens, manual edges (no hotspotId), and still-existing hotspot edges
  const retained = existingEdges.filter((e) => {
    if (e.sourceScreenId !== updatedScreen.id) return true;
    if (!e.hotspotId) return true;
    return validHotspotIds.has(e.hotspotId);
  });

  // Update or insert edges for hotspots that have a valid targetScreenId
  const nextEdges = [...retained];
  updatedScreen.hotspots.forEach((hs) => {
    if (!hs.targetScreenId) {
      const idx = nextEdges.findIndex((e) => e.hotspotId === hs.id);
      if (idx !== -1) nextEdges.splice(idx, 1);
      return;
    }

    const existingIdx = nextEdges.findIndex((e) => e.hotspotId === hs.id);
    if (existingIdx !== -1) {
      nextEdges[existingIdx] = {
        ...nextEdges[existingIdx],
        targetScreenId: hs.targetScreenId,
        label: hs.label,
        kind: hs.edgeKind,
      };
    } else {
      nextEdges.push({
        id: generateId('edge'),
        sourceScreenId: updatedScreen.id,
        targetScreenId: hs.targetScreenId,
        label: hs.label,
        kind: hs.edgeKind,
        hotspotId: hs.id,
      });
    }
  });

  return nextEdges;
}

class CanvasErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Erro inesperado' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center bg-slate-950 p-6 text-center">
          <p className="text-sm font-bold text-white">
            Ocorreu um erro ao renderizar o canvas
          </p>
          <p className="text-xs text-slate-400 mt-1 max-w-md">
            Seus dados continuam salvos com segurança. ({this.state.message})
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Restaurar Canvas
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [projects, setProjects] = useState<ProtoProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const [editingScreen, setEditingScreen] = useState<{
    screenId: string;
    tab?: 'hotspots' | 'comments' | 'details';
  } | null>(null);
  const [presenting, setPresenting] = useState<{
    active: boolean;
    startScreenId?: string;
  }>({ active: false });
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [showExportPdfModal, setShowExportPdfModal] = useState(false);
  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Load projects from IndexedDB on boot (or seed demo project on first visit)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const stored = await listProjects();
        if (!mounted) return;
        if (stored.length > 0) {
          setProjects(stored);
          const lastId = localStorage.getItem('voxflow_active_project');
          const chosen = stored.find((p) => p.id === lastId) || stored[0];
          setActiveProjectId(chosen.id);
        } else {
          const demo = createDemoProject();
          await saveProject(demo);
          if (!mounted) return;
          setProjects([demo]);
          setActiveProjectId(demo.id);
        }
      } catch {
        const demo = createDemoProject();
        if (!mounted) return;
        setProjects([demo]);
        setActiveProjectId(demo.id);
      } finally {
        if (mounted) {
          setLoading(false);
          setTimeout(() => setFitTrigger((n) => n + 1), 60);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) || projects[0] || null;

  useEffect(() => {
    if (activeProjectId) {
      localStorage.setItem('voxflow_active_project', activeProjectId);
    }
  }, [activeProjectId]);

  // Persist active project changes to IndexedDB (debounced 250ms)
  const mutateActiveProject = useCallback(
    (updater: (prev: ProtoProject) => ProtoProject) => {
      setProjects((prevList) => {
        const targetId = activeProjectId || prevList[0]?.id;
        if (!targetId) return prevList;
        let updatedProj: ProtoProject | null = null;
        const nextList = prevList.map((p) => {
          if (p.id !== targetId) return p;
          updatedProj = {
            ...updater(p),
            updatedAt: new Date().toISOString(),
          };
          return updatedProj;
        });

        if (updatedProj) {
          const toSave = updatedProj;
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = window.setTimeout(() => {
            saveProject(toSave).catch(console.error);
          }, 220);
        }
        return nextList;
      });
    },
    [activeProjectId]
  );

  // Add multiple screenshot files to the active project
  const handleAddScreens = useCallback(
    async (fileList: FileList | File[], worldPoint?: { x: number; y: number }) => {
      const files = Array.from(fileList).filter((f) =>
        f.type.startsWith('image/')
      );
      if (files.length === 0) {
        showToast('Selecione apenas arquivos de imagem (PNG, JPG, WebP).');
        return;
      }

      try {
        const loadedImages = await Promise.all(files.map(readImageFile));
        const now = new Date().toISOString();

        mutateActiveProject((proj) => {
          const existingCount = proj.screens.length;
          let baseX = worldPoint?.x ?? 80;
          let baseY = worldPoint?.y ?? 120;

          if (!worldPoint && existingCount > 0) {
            const rightmost = proj.screens.reduce(
              (acc, s) => (s.x > acc.x ? s : acc),
              proj.screens[0]
            );
            baseX = rightmost.x + CARD_WIDTH + 130;
            baseY = rightmost.y;
          }

          const newScreens: ScreenNode[] = loadedImages.map((img, i) => ({
            id: generateId('scr'),
            title: img.suggestedTitle || `Tela ${existingCount + i + 1}`,
            description: '',
            imageDataUrl: img.dataUrl,
            imageWidth: img.width,
            imageHeight: img.height,
            x: Math.round(baseX + i * (CARD_WIDTH + 110)),
            y: Math.round(baseY),
            status: 'pending',
            isStart: existingCount === 0 && i === 0,
            hotspots: [],
            comments: [],
            updatedAt: now,
          }));

          return {
            ...proj,
            screens: [...proj.screens, ...newScreens],
          };
        });

        showToast(
          loadedImages.length === 1
            ? '1 print adicionado ao fluxo!'
            : `${loadedImages.length} prints adicionados ao fluxo!`
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Erro ao processar imagem.'
        );
      }
    },
    [mutateActiveProject, showToast]
  );

  // Global Ctrl+V clipboard screenshot paste on the canvas!
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (
        editingScreen ||
        presenting.active ||
        showProjectsModal ||
        showExportPdfModal ||
        showCompanyModal
      )
        return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            const namedFile = new File(
              [file],
              `Print ${new Date().toLocaleTimeString('pt-BR').replace(/:/g, '-')}.png`,
              { type: file.type }
            );
            imageFiles.push(namedFile);
          }
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        handleAddScreens(imageFiles);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [
    editingScreen,
    handleAddScreens,
    presenting.active,
    showProjectsModal,
    showExportPdfModal,
    showCompanyModal,
  ]);

  // Project management handlers
  const handleCreateProject = async (name: string, description: string) => {
    const now = new Date().toISOString();
    const defaultCompany = loadDefaultCompany();
    const newProj: ProtoProject = {
      id: generateId('proj'),
      name,
      description,
      company: defaultCompany,
      screens: [],
      edges: [],
      createdAt: now,
      updatedAt: now,
    };
    await saveProject(newProj);
    setProjects((prev) => [newProj, ...prev]);
    setActiveProjectId(newProj.id);
    setFitTrigger((n) => n + 1);
    showToast(`Projeto "${name}" criado!`);
  };

  const handleCreateDemo = async () => {
    const defaultCompany = loadDefaultCompany();
    const demo: ProtoProject = {
      ...createDemoProject(),
      company: defaultCompany,
    };
    await saveProject(demo);
    setProjects((prev) => [demo, ...prev]);
    setActiveProjectId(demo.id);
    setTimeout(() => setFitTrigger((n) => n + 1), 60);
    showToast('Projeto exemplo carregado!');
  };

  const handleSaveCompany = (
    company: CompanyInfo | undefined,
    saveAsDefault: boolean
  ) => {
    mutateActiveProject((p) => ({ ...p, company }));
    if (saveAsDefault) {
      saveDefaultCompany(company);
    }
    showToast(
      company
        ? 'Marca e dados da empresa salvos!'
        : 'Dados da empresa removidos do projeto.'
    );
  };

  const handleDuplicateProject = async (proj: ProtoProject) => {
    const now = new Date().toISOString();
    const copy: ProtoProject = {
      ...JSON.parse(JSON.stringify(proj)),
      id: generateId('proj'),
      name: `${proj.name} (Cópia)`,
      createdAt: now,
      updatedAt: now,
    };
    await saveProject(copy);
    setProjects((prev) => [copy, ...prev]);
    setActiveProjectId(copy.id);
    showToast('Projeto duplicado!');
  };

  const handleDeleteProject = async (projectId: string) => {
    await deleteProject(projectId);
    setProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== projectId);
      if (activeProjectId === projectId && remaining[0]) {
        setActiveProjectId(remaining[0].id);
      }
      return remaining;
    });
    showToast('Projeto removido.');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseImportedProjectJson(text);
      await saveProject(imported);
      setProjects((prev) => [imported, ...prev]);
      setActiveProjectId(imported.id);
      setTimeout(() => setFitTrigger((n) => n + 1), 60);
      showToast(`Projeto "${imported.name}" importado com sucesso!`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao importar arquivo JSON.'
      );
    }
  };

  const handleCopyReport = async () => {
    if (!activeProject) return;
    const md = buildHomologationMarkdown(activeProject);
    try {
      await navigator.clipboard.writeText(md);
      showToast('Ata de homologação copiada em Markdown!');
    } catch {
      showToast('Erro ao copiar para a área de transferência.');
    }
  };

  if (loading || !activeProject) {
    return (
      <div className="h-screen w-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">
        Carregando VoxFlow...
      </div>
    );
  }

  const activeEditorScreen = editingScreen
    ? activeProject.screens.find((s) => s.id === editingScreen.screenId) || null
    : null;

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 overflow-hidden">
      <HeaderBar
        project={activeProject}
        onRenameProject={(name) =>
          mutateActiveProject((p) => ({ ...p, name }))
        }
        onOpenProjects={() => setShowProjectsModal(true)}
        onOpenCompanySettings={() => setShowCompanyModal(true)}
        onAddScreens={(files) => handleAddScreens(files)}
        onAutoLayout={() => {
          mutateActiveProject((p) => ({
            ...p,
            screens: autoLayoutScreens(p.screens, p.edges),
          }));
          setTimeout(() => setFitTrigger((n) => n + 1), 40);
          showToast('Telas organizadas automaticamente!');
        }}
        onExportJson={() => {
          exportProjectToJson(activeProject);
          showToast('Arquivo .voxflow.json exportado!');
        }}
        onExportPdf={() => setShowExportPdfModal(true)}
        onImportJson={handleImportJson}
        onCopyReport={handleCopyReport}
        onStartPresentation={() =>
          setPresenting({ active: true, startScreenId: undefined })
        }
      />

      <CanvasErrorBoundary>
        <FlowCanvas
        screens={activeProject.screens}
        edges={activeProject.edges}
        fitTrigger={fitTrigger}
        onMoveScreens={(updates) =>
          mutateActiveProject((p) => {
            const byId = new Map(updates.map((u) => [u.id, u]));
            return {
              ...p,
              screens: p.screens.map((s) => {
                const pos = byId.get(s.id);
                return pos ? { ...s, x: pos.x, y: pos.y } : s;
              }),
            };
          })
        }
        onOpenScreenEditor={(screenId, tab) =>
          setEditingScreen({ screenId, tab })
        }
        onStartFromScreen={(screenId) =>
          setPresenting({ active: true, startScreenId: screenId })
        }
        onDeleteScreen={(screenId) =>
          mutateActiveProject((p) => {
            const remaining = p.screens.filter((s) => s.id !== screenId);
            if (
              remaining.length > 0 &&
              !remaining.some((s) => s.isStart)
            ) {
              remaining[0] = { ...remaining[0], isStart: true };
            }
            return {
              ...p,
              screens: remaining.map((s) => ({
                ...s,
                hotspots: s.hotspots.filter(
                  (h) => h.targetScreenId !== screenId
                ),
              })),
              edges: p.edges.filter(
                (e) =>
                  e.sourceScreenId !== screenId && e.targetScreenId !== screenId
              ),
            };
          })
        }
        onSetStartScreen={(screenId) => {
          mutateActiveProject((p) => ({
            ...p,
            screens: p.screens.map((s) => ({
              ...s,
              isStart: s.id === screenId,
            })),
          }));
          showToast('Tela inicial atualizada!');
        }}
        onCycleScreenStatus={(screenId, status) =>
          mutateActiveProject((p) => ({
            ...p,
            screens: p.screens.map((s) =>
              s.id === screenId ? { ...s, status } : s
            ),
          }))
        }
        onCreateEdge={(sourceId, targetId) => {
          mutateActiveProject((p) => {
            const target = p.screens.find((s) => s.id === targetId);
            const newEdge: FlowEdge = {
              id: generateId('edge'),
              sourceScreenId: sourceId,
              targetScreenId: targetId,
              label: target ? `Ir para ${target.title}` : 'Avançar',
              kind: 'primary',
            };
            return {
              ...p,
              edges: [...p.edges, newEdge],
            };
          });
          showToast('Conexão criada! Clique na seta para editar o rótulo.');
        }}
        onUpdateEdge={(edgeId, patch) =>
          mutateActiveProject((p) => {
            const targetEdge = p.edges.find((e) => e.id === edgeId);
            const nextEdges = p.edges.map((e) =>
              e.id === edgeId ? { ...e, ...patch } : e
            );
            // If linked to a hotspot, keep hotspot label & kind synced
            const nextScreens = targetEdge?.hotspotId
              ? p.screens.map((s) =>
                  s.id === targetEdge.sourceScreenId
                    ? {
                        ...s,
                        hotspots: s.hotspots.map((h) =>
                          h.id === targetEdge.hotspotId
                            ? {
                                ...h,
                                label: patch.label ?? h.label,
                                edgeKind: patch.kind ?? h.edgeKind,
                              }
                            : h
                        ),
                      }
                    : s
                )
              : p.screens;
            return { ...p, screens: nextScreens, edges: nextEdges };
          })
        }
        onDeleteEdge={(edgeId) =>
          mutateActiveProject((p) => {
            const targetEdge = p.edges.find((e) => e.id === edgeId);
            return {
              ...p,
              edges: p.edges.filter((e) => e.id !== edgeId),
              screens: targetEdge?.hotspotId
                ? p.screens.map((s) =>
                    s.id === targetEdge.sourceScreenId
                      ? {
                          ...s,
                          hotspots: s.hotspots.filter(
                            (h) => h.id !== targetEdge.hotspotId
                          ),
                        }
                      : s
                  )
                : p.screens,
            };
          })
        }
        onDropFiles={handleAddScreens}
        onLoadDemo={handleCreateDemo}
      />
      </CanvasErrorBoundary>

      {/* Screen Studio Modal (Hotspots, Comment Pins, Details) */}
      {activeEditorScreen && (
        <ScreenEditorModal
          screen={activeEditorScreen}
          allScreens={activeProject.screens}
          initialTab={editingScreen?.tab}
          onUpdateScreen={(updatedScreen) =>
            mutateActiveProject((p) => ({
              ...p,
              screens: p.screens.map((s) =>
                s.id === updatedScreen.id ? updatedScreen : s
              ),
              edges: syncHotspotEdges(p.edges, updatedScreen),
            }))
          }
          onSetStartScreen={(screenId) => {
            mutateActiveProject((p) => ({
              ...p,
              screens: p.screens.map((s) => ({
                ...s,
                isStart: s.id === screenId,
              })),
            }));
            showToast('Tela inicial definida!');
          }}
          onSwitchScreen={(screenId) =>
            setEditingScreen((prev) => ({ screenId, tab: prev?.tab }))
          }
          onPresentFromHere={(screenId) => {
            setEditingScreen(null);
            setPresenting({ active: true, startScreenId: screenId });
          }}
          onClose={() => setEditingScreen(null)}
        />
      )}

      {/* Fullscreen Presentation & Live Homologation Mode */}
      {presenting.active && (
        <PresentationMode
          project={activeProject}
          initialScreenId={presenting.startScreenId}
          onUpdateScreenStatus={(screenId, status: HomologationStatus) =>
            mutateActiveProject((p) => ({
              ...p,
              screens: p.screens.map((s) =>
                s.id === screenId ? { ...s, status } : s
              ),
            }))
          }
          onAddCommentPin={(screenId, pin: CommentPin) =>
            mutateActiveProject((p) => ({
              ...p,
              screens: p.screens.map((s) =>
                s.id === screenId
                  ? { ...s, comments: [...s.comments, pin] }
                  : s
              ),
            }))
          }
          onToggleCommentResolved={(screenId, commentId) =>
            mutateActiveProject((p) => ({
              ...p,
              screens: p.screens.map((s) =>
                s.id === screenId
                  ? {
                      ...s,
                      comments: s.comments.map((c) =>
                        c.id === commentId
                          ? { ...c, resolved: !c.resolved }
                          : c
                      ),
                    }
                  : s
              ),
            }))
          }
          onExportPdf={() => setShowExportPdfModal(true)}
          onClose={() => setPresenting({ active: false })}
        />
      )}

      {/* Project Manager Modal */}
      {showProjectsModal && (
        <ProjectManagerModal
          projects={projects}
          activeProjectId={activeProject.id}
          onSelect={(id) => {
            setActiveProjectId(id);
            setTimeout(() => setFitTrigger((n) => n + 1), 60);
          }}
          onCreate={handleCreateProject}
          onCreateDemo={handleCreateDemo}
          onDuplicate={handleDuplicateProject}
          onDelete={handleDeleteProject}
          onImportFile={handleImportJson}
          onClose={() => setShowProjectsModal(false)}
        />
      )}

      {/* Export PDF Modal */}
      {showExportPdfModal && (
        <ExportPdfModal
          project={activeProject}
          onOpenCompanySettings={() => setShowCompanyModal(true)}
          onSuccess={() => showToast('PDF de homologação gerado e baixado!')}
          onClose={() => setShowExportPdfModal(false)}
        />
      )}

      {/* Company Brand & Info Modal */}
      {showCompanyModal && (
        <CompanySettingsModal
          company={activeProject.company}
          projectName={activeProject.name}
          onSave={handleSaveCompany}
          onClose={() => setShowCompanyModal(false)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-indigo-500/40 bg-slate-900/95 backdrop-blur-md px-4 py-2.5 text-xs font-semibold text-white shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}

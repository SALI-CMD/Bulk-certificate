import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CertificateTemplate,
  CsvDataset,
  ExportMode,
  ExportQuality,
  ExportSettings,
  FontEntry,
  GenerationProgress,
  ProjectData,
  RecipientOverridesMap,
  TextLayer,
  ThemeMode,
} from './types';
import {
  clearAllStorage,
  deleteProject,
  deleteTemplateAsset,
  getMeta,
  getTemplateAsset,
  listProjects,
  saveProject,
  saveTemplateAsset,
  setMeta,
} from './utils/indexedDb';
import { createSampleDataset } from './utils/csvUtils';
import {
  createDefaultLayer,
  createPlaceholderTemplates,
  parseUploadedTemplateFile,
  renderTemplatePreviewAndThumb,
} from './utils/templateManager';
import {
  fontRegistry,
  getStandardSystemFontEntries,
} from './utils/fontManager';
import { mergeLayerWithOverride } from './utils/textUtils';
import { buildCurrentCertificateFilename } from './utils/filenameUtils';
import {
  generateSingleCertificatePdf,
  runBulkCertificateExport,
  triggerBlobDownload,
} from './utils/pdfExporter';
import { TopBar } from './components/TopBar';
import { LeftPanel, type LeftPanelTab } from './components/LeftPanel';
import { CertificateCanvas } from './components/CertificateCanvas';
import { RightPanel } from './components/RightPanel';
import { BottomBar } from './components/BottomBar';
import { CurrentPdfModal } from './components/CurrentPdfModal';
import { ExportModal } from './components/ExportModal';
import { ProgressModal } from './components/ProgressModal';
import { ProjectModal } from './components/ProjectModal';
import { CsvTableModal } from './components/CsvTableModal';

interface HistorySnapshot {
  templates: CertificateTemplate[];
  activeTemplateId: string;
  recipientOverrides: RecipientOverridesMap;
  csv?: CsvDataset;
}

const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  quality: 'high',
  filenamePreset: '{Name}',
  customFilenamePattern: '{Name}_{Course}',
};

function createProjectRecord(
  name: string,
  templates: CertificateTemplate[],
  csv: CsvDataset,
): ProjectData {
  const now = Date.now();
  return {
    id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    createdAt: now,
    updatedAt: now,
    activeTemplateId: templates[0]?.id ?? '',
    templates,
    csv,
    manualData: {},
    recipientOverrides: {},
    exportSettings: { ...DEFAULT_EXPORT_SETTINGS },
    showRulers: true,
    showGrid: false,
    gridSize: 24,
    snapToCenter: true,
    snapToGuides: true,
  };
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [project, setProject] = useState<ProjectData | null>(null);
  const [allProjects, setAllProjects] = useState<ProjectData[]>([]);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');

  // In-memory asset caches for active project templates
  const [templateBytesMap, setTemplateBytesMap] = useState<
    Record<string, Uint8Array>
  >({});
  const [previewsMap, setPreviewsMap] = useState<Record<string, string>>({});
  const [thumbnailsMap, setThumbnailsMap] = useState<Record<string, string>>({});

  // Fonts
  const [fonts, setFonts] = useState<FontEntry[]>(() =>
    getStandardSystemFontEntries(),
  );
  const [localFontsLoaded, setLocalFontsLoaded] = useState(false);

  // UI state
  const [leftTab, setLeftTab] = useState<LeftPanelTab>('templates');
  const [mobileSection, setMobileSection] = useState<
    'canvas' | 'templates' | 'csv' | 'layers' | 'style'
  >('canvas');
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [activeRecipientIndex, setActiveRecipientIndex] = useState(0);
  const [editScope, setEditScope] = useState<'template' | 'recipient'>(
    'template',
  );
  const [zoom, setZoom] = useState(0.85);
  const [fitMode, setFitMode] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  // Modals & Progress
  const [currentPdfModalOpen, setCurrentPdfModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [progress, setProgress] = useState<GenerationProgress | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastBulkModeRef = useRef<'selected' | 'all-zip' | 'all-combined'>(
    'all-zip',
  );

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  // Apply theme class to document root
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    void setMeta('theme', theme);
  }, [theme]);

  const hydrateTemplateAssets = useCallback(
    async (templates: CertificateTemplate[]) => {
      const nextBytes: Record<string, Uint8Array> = {};
      const nextPreviews: Record<string, string> = {};
      const nextThumbs: Record<string, string> = {};

      for (const tpl of templates) {
        try {
          const bytes = await getTemplateAsset(tpl.id);
          if (bytes) {
            nextBytes[tpl.id] = bytes;
            const rendered = await renderTemplatePreviewAndThumb(
              bytes,
              tpl.mimeType,
              tpl.widthPt,
              tpl.heightPt,
            );
            nextPreviews[tpl.id] = rendered.previewDataUrl;
            nextThumbs[tpl.id] = rendered.thumbnailDataUrl;
          }
        } catch {
          // Skip broken asset so workspace still opens cleanly
        }
      }

      setTemplateBytesMap((prev) => ({ ...prev, ...nextBytes }));
      setPreviewsMap((prev) => ({ ...prev, ...nextPreviews }));
      setThumbnailsMap((prev) => ({ ...prev, ...nextThumbs }));
    },
    [],
  );

  // Bootstrap application from IndexedDB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        try {
          const savedTheme = await getMeta('theme');
          if (!cancelled && (savedTheme === 'light' || savedTheme === 'dark')) {
            setTheme(savedTheme);
          }
        } catch {
          // Ignore theme read error
        }

        try {
          const [bundledInter, customFonts] = await Promise.all([
            fontRegistry.loadBundledStaticInterFonts(),
            fontRegistry.loadPersistedCustomFonts(),
          ]);
          let nextFonts: FontEntry[] = [
            ...bundledInter,
            ...customFonts,
            ...getStandardSystemFontEntries(),
          ];

          if (
            fontRegistry.isLocalFontAccessSupported() &&
            typeof navigator !== 'undefined' &&
            navigator.permissions?.query
          ) {
            try {
              const perm = await navigator.permissions.query({
                name: 'local-fonts' as PermissionName,
              });
              if (perm.state === 'granted') {
                const localEntries = await fontRegistry.queryInstalledLocalFonts();
                nextFonts = [
                  ...bundledInter,
                  ...customFonts,
                  ...localEntries,
                  ...getStandardSystemFontEntries(),
                ];
                if (!cancelled) setLocalFontsLoaded(true);
              }
            } catch {
              // Ignore permissions query unsupported
            }
          }

          if (!cancelled) {
            setFonts(nextFonts);
          }
        } catch {
          // Ignore font load error
        }

        const existingProjects = await listProjects().catch(() => []);
        if (
          existingProjects.length > 0 &&
          existingProjects[0]?.templates?.length > 0
        ) {
          const lastId = await getMeta('lastProjectId').catch(() => undefined);
          const candidate =
            existingProjects.find((p) => p.id === lastId) ?? existingProjects[0];
          const target =
            candidate.templates && candidate.templates.length > 0
              ? candidate
              : existingProjects.find((p) => p.templates?.length > 0) ??
                candidate;

          await hydrateTemplateAssets(target.templates);
          if (!cancelled) {
            setProject(target);
            setAllProjects(existingProjects);
            setSelectedLayerId(
              target.templates.find((t) => t.id === target.activeTemplateId)
                ?.layers[0]?.id ?? null,
            );
          }
        } else {
          const { templates, assets } = await createPlaceholderTemplates();
          for (const asset of assets) {
            await saveTemplateAsset(asset.templateId, asset.bytes).catch(
              () => {},
            );
          }
          const initialCsv = createSampleDataset();
          const initialProject = createProjectRecord(
            'Certificate Project 01',
            templates,
            initialCsv,
          );
          await saveProject(initialProject).catch(() => {});
          await setMeta('lastProjectId', initialProject.id).catch(() => {});

          if (!cancelled) {
            const bytesObj: Record<string, Uint8Array> = {};
            const prevObj: Record<string, string> = {};
            const thumbObj: Record<string, string> = {};
            for (const a of assets) {
              bytesObj[a.templateId] = a.bytes;
              if (a.previewDataUrl) prevObj[a.templateId] = a.previewDataUrl;
              if (a.thumbnailDataUrl) thumbObj[a.templateId] = a.thumbnailDataUrl;
            }
            setTemplateBytesMap(bytesObj);
            setPreviewsMap(prevObj);
            setThumbnailsMap(thumbObj);
            setProject(initialProject);
            setAllProjects([initialProject]);
            setSelectedLayerId(templates[0]?.layers[0]?.id ?? null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setBootstrapError(
            err instanceof Error
              ? err.message
              : 'Failed to initialize local workspace.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [hydrateTemplateAssets]);

  // Debounced auto-save to IndexedDB
  useEffect(() => {
    if (!project || loading) return;
    setSaveStatus('saving');
    const timer = setTimeout(() => {
      const updated = { ...project, updatedAt: Date.now() };
      saveProject(updated)
        .then(() => {
          setSaveStatus('saved');
          setAllProjects((prev) => {
            const idx = prev.findIndex((p) => p.id === updated.id);
            if (idx === -1) return [updated, ...prev];
            const next = [...prev];
            next[idx] = updated;
            return next.sort((a, b) => b.updatedAt - a.updatedAt);
          });
        })
        .catch(() => setSaveStatus('saved'));
    }, 550);
    return () => clearTimeout(timer);
  }, [project, loading]);

  const activeTemplate = useMemo(() => {
    if (!project) return null;
    return (
      project.templates.find((t) => t.id === project.activeTemplateId) ??
      project.templates[0] ??
      null
    );
  }, [project]);

  const activeRow = useMemo(() => {
    if (!project || project.csv.rows.length === 0) return undefined;
    const idx = Math.max(
      0,
      Math.min(activeRecipientIndex, project.csv.rows.length - 1),
    );
    return project.csv.rows[idx];
  }, [project, activeRecipientIndex]);

  const activeRecipientOverrides = useMemo(() => {
    if (!project || !activeTemplate || !activeRow) return {};
    return project.recipientOverrides[activeTemplate.id]?.[activeRow.id] ?? {};
  }, [project, activeTemplate, activeRow]);

  const effectiveLayers = useMemo(() => {
    if (!activeTemplate) return [];
    return activeTemplate.layers.map((layer) =>
      mergeLayerWithOverride(layer, activeRecipientOverrides[layer.id]),
    );
  }, [activeTemplate, activeRecipientOverrides]);

  const recipientOverrideLayerIds = useMemo(
    () => new Set(Object.keys(activeRecipientOverrides)),
    [activeRecipientOverrides],
  );

  const selectedEffectiveLayer = useMemo(
    () => effectiveLayers.find((l) => l.id === selectedLayerId) ?? null,
    [effectiveLayers, selectedLayerId],
  );

  const pushHistory = useCallback(
    (curr: ProjectData, includeCsv = false) => {
      const snap: HistorySnapshot = {
        templates: structuredClone(curr.templates),
        activeTemplateId: curr.activeTemplateId,
        recipientOverrides: structuredClone(curr.recipientOverrides),
        csv: includeCsv ? structuredClone(curr.csv) : undefined,
      };
      setUndoStack((prev) => [...prev.slice(-49), snap]);
      setRedoStack([]);
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setProject((curr) => {
      if (!curr || undoStack.length === 0) return curr;
      const previous = undoStack[undoStack.length - 1];
      const currentSnap: HistorySnapshot = {
        templates: structuredClone(curr.templates),
        activeTemplateId: curr.activeTemplateId,
        recipientOverrides: structuredClone(curr.recipientOverrides),
        csv: previous.csv ? structuredClone(curr.csv) : undefined,
      };
      setUndoStack((prev) => prev.slice(0, -1));
      setRedoStack((prev) => [...prev, currentSnap]);
      return {
        ...curr,
        templates: previous.templates,
        activeTemplateId: previous.activeTemplateId,
        recipientOverrides: previous.recipientOverrides,
        csv: previous.csv ?? curr.csv,
      };
    });
  }, [undoStack]);

  const handleRedo = useCallback(() => {
    setProject((curr) => {
      if (!curr || redoStack.length === 0) return curr;
      const next = redoStack[redoStack.length - 1];
      const currentSnap: HistorySnapshot = {
        templates: structuredClone(curr.templates),
        activeTemplateId: curr.activeTemplateId,
        recipientOverrides: structuredClone(curr.recipientOverrides),
        csv: next.csv ? structuredClone(curr.csv) : undefined,
      };
      setRedoStack((prev) => prev.slice(0, -1));
      setUndoStack((prev) => [...prev, currentSnap]);
      return {
        ...curr,
        templates: next.templates,
        activeTemplateId: next.activeTemplateId,
        recipientOverrides: next.recipientOverrides,
        csv: next.csv ?? curr.csv,
      };
    });
  }, [redoStack]);

  // Global keyboard shortcuts (Undo / Redo / Escape fullscreen)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fullscreen) {
        setFullscreen(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen, handleUndo, handleRedo]);

  // Update layer helper (respects editScope: 'template' vs 'recipient')
  const updateLayer = useCallback(
    (layerId: string, patch: Partial<TextLayer>, recordHistory = true) => {
      setProject((curr) => {
        if (!curr) return curr;
        if (recordHistory) pushHistory(curr);

        const tplId = curr.activeTemplateId;
        if (editScope === 'recipient' && activeRow) {
          const tplOverrides = { ...(curr.recipientOverrides[tplId] ?? {}) };
          const rowOverrides = { ...(tplOverrides[activeRow.id] ?? {}) };
          rowOverrides[layerId] = {
            ...(rowOverrides[layerId] ?? {}),
            ...patch,
          };
          tplOverrides[activeRow.id] = rowOverrides;
          return {
            ...curr,
            recipientOverrides: {
              ...curr.recipientOverrides,
              [tplId]: tplOverrides,
            },
          };
        }

        return {
          ...curr,
          templates: curr.templates.map((tpl) => {
            if (tpl.id !== tplId) return tpl;
            return {
              ...tpl,
              updatedAt: Date.now(),
              layers: tpl.layers.map((l) =>
                l.id === layerId ? { ...l, ...patch } : l,
              ),
            };
          }),
        };
      });
    },
    [editScope, activeRow, pushHistory],
  );

  const handleResetRecipientOverride = useCallback(
    (layerId: string) => {
      if (!activeRow || !activeTemplate) return;
      setProject((curr) => {
        if (!curr) return curr;
        pushHistory(curr);
        const tplOverrides = {
          ...(curr.recipientOverrides[activeTemplate.id] ?? {}),
        };
        const rowOverrides = { ...(tplOverrides[activeRow.id] ?? {}) };
        delete rowOverrides[layerId];
        if (Object.keys(rowOverrides).length === 0) {
          delete tplOverrides[activeRow.id];
        } else {
          tplOverrides[activeRow.id] = rowOverrides;
        }
        return {
          ...curr,
          recipientOverrides: {
            ...curr.recipientOverrides,
            [activeTemplate.id]: tplOverrides,
          },
        };
      });
    },
    [activeRow, activeTemplate, pushHistory],
  );

  // Template management
  const handleSelectTemplate = (id: string) => {
    setProject((curr) => (curr ? { ...curr, activeTemplateId: id } : curr));
    const target = project?.templates.find((t) => t.id === id);
    setSelectedLayerId(target?.layers[0]?.id ?? null);
    setFitMode(true);
  };

  const handleUploadNewTemplate = async (file: File) => {
    const { template, asset } = await parseUploadedTemplateFile(file);
    await saveTemplateAsset(asset.templateId, asset.bytes);
    setTemplateBytesMap((prev) => ({
      ...prev,
      [asset.templateId]: asset.bytes,
    }));
    if (asset.previewDataUrl) {
      setPreviewsMap((prev) => ({
        ...prev,
        [asset.templateId]: asset.previewDataUrl!,
      }));
    }
    if (asset.thumbnailDataUrl) {
      setThumbnailsMap((prev) => ({
        ...prev,
        [asset.templateId]: asset.thumbnailDataUrl!,
      }));
    }

    setProject((curr) => {
      if (!curr) return curr;
      pushHistory(curr);
      return {
        ...curr,
        templates: [...curr.templates, template],
        activeTemplateId: template.id,
      };
    });
    setSelectedLayerId(template.layers[0]?.id ?? null);
    setFitMode(true);
  };

  const handleReplaceTemplate = async (id: string, file: File) => {
    const existing = project?.templates.find((t) => t.id === id);
    const { template, asset } = await parseUploadedTemplateFile(file, existing);
    await saveTemplateAsset(asset.templateId, asset.bytes);
    setTemplateBytesMap((prev) => ({
      ...prev,
      [asset.templateId]: asset.bytes,
    }));
    if (asset.previewDataUrl) {
      setPreviewsMap((prev) => ({
        ...prev,
        [asset.templateId]: asset.previewDataUrl!,
      }));
    }
    if (asset.thumbnailDataUrl) {
      setThumbnailsMap((prev) => ({
        ...prev,
        [asset.templateId]: asset.thumbnailDataUrl!,
      }));
    }

    setProject((curr) => {
      if (!curr) return curr;
      pushHistory(curr);
      return {
        ...curr,
        templates: curr.templates.map((t) => (t.id === id ? template : t)),
      };
    });
    setFitMode(true);
  };

  const handleRenameTemplate = (id: string, newName: string) => {
    setProject((curr) => {
      if (!curr) return curr;
      pushHistory(curr);
      return {
        ...curr,
        templates: curr.templates.map((t) =>
          t.id === id ? { ...t, name: newName, updatedAt: Date.now() } : t,
        ),
      };
    });
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!project || project.templates.length <= 1) return;
    await deleteTemplateAsset(id);
    setProject((curr) => {
      if (!curr) return curr;
      pushHistory(curr);
      const remaining = curr.templates.filter((t) => t.id !== id);
      const nextActive =
        curr.activeTemplateId === id
          ? (remaining[0]?.id ?? '')
          : curr.activeTemplateId;
      const nextOverrides = { ...curr.recipientOverrides };
      delete nextOverrides[id];
      return {
        ...curr,
        templates: remaining,
        activeTemplateId: nextActive,
        recipientOverrides: nextOverrides,
      };
    });
  };

  // Layer actions
  const handleAddStaticLayer = () => {
    if (!activeTemplate) return;
    const layer = createDefaultLayer({
      name: `Static Text ${activeTemplate.layers.length + 1}`,
      mode: 'static',
      text: 'Certificate Text',
      x: Math.max(20, Math.round(activeTemplate.widthPt / 2 - 160)),
      y: Math.max(20, Math.round(activeTemplate.heightPt / 2 - 24)),
      width: Math.min(320, activeTemplate.widthPt - 40),
      height: 48,
    });
    setProject((curr) => {
      if (!curr) return curr;
      pushHistory(curr);
      return {
        ...curr,
        templates: curr.templates.map((t) =>
          t.id === activeTemplate.id
            ? { ...t, layers: [...t.layers, layer] }
            : t,
        ),
      };
    });
    setSelectedLayerId(layer.id);
    setLeftTab('layers');
  };

  const handleAddDynamicLayer = (columnName: string) => {
    if (!activeTemplate) return;
    const layer = createDefaultLayer({
      name: columnName,
      mode: 'dynamic',
      csvColumn: columnName,
      text: `{{${columnName}}}`,
      fontSize: columnName.toLowerCase() === 'name' ? 36 : 18,
      bold: columnName.toLowerCase() === 'name',
      fontWeight: columnName.toLowerCase() === 'name' ? 700 : 400,
      autoFit: true,
      x: Math.max(20, Math.round(activeTemplate.widthPt / 2 - 180)),
      y: Math.max(20, Math.round(activeTemplate.heightPt / 2 - 28)),
      width: Math.min(360, activeTemplate.widthPt - 40),
      height: 56,
    });
    setProject((curr) => {
      if (!curr) return curr;
      pushHistory(curr);
      return {
        ...curr,
        templates: curr.templates.map((t) =>
          t.id === activeTemplate.id
            ? { ...t, layers: [...t.layers, layer] }
            : t,
        ),
      };
    });
    setSelectedLayerId(layer.id);
    setLeftTab('layers');
  };

  const handleDuplicateLayer = (id: string) => {
    if (!activeTemplate) return;
    const src = activeTemplate.layers.find((l) => l.id === id);
    if (!src) return;
    const copy: TextLayer = {
      ...src,
      id: `layer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: `${src.name} Copy`,
      x: src.x + 16,
      y: src.y + 16,
      locked: false,
    };
    setProject((curr) => {
      if (!curr) return curr;
      pushHistory(curr);
      return {
        ...curr,
        templates: curr.templates.map((t) =>
          t.id === activeTemplate.id
            ? { ...t, layers: [...t.layers, copy] }
            : t,
        ),
      };
    });
    setSelectedLayerId(copy.id);
  };

  const handleDeleteLayer = (id: string) => {
    if (!activeTemplate) return;
    setProject((curr) => {
      if (!curr) return curr;
      pushHistory(curr);
      return {
        ...curr,
        templates: curr.templates.map((t) =>
          t.id === activeTemplate.id
            ? { ...t, layers: t.layers.filter((l) => l.id !== id) }
            : t,
        ),
      };
    });
    if (selectedLayerId === id) setSelectedLayerId(null);
  };

  const handleMoveLayerOrder = (id: string, direction: 'up' | 'down') => {
    if (!activeTemplate) return;
    setProject((curr) => {
      if (!curr) return curr;
      pushHistory(curr);
      return {
        ...curr,
        templates: curr.templates.map((t) => {
          if (t.id !== activeTemplate.id) return t;
          const idx = t.layers.findIndex((l) => l.id === id);
          if (idx === -1) return t;
          const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
          if (targetIdx < 0 || targetIdx >= t.layers.length) return t;
          const next = [...t.layers];
          const [moved] = next.splice(idx, 1);
          next.splice(targetIdx, 0, moved);
          return { ...t, layers: next };
        }),
      };
    });
  };

  const handleResetLayerPosition = (id: string) => {
    if (!activeTemplate) return;
    const layer = effectiveLayers.find((l) => l.id === id);
    if (!layer) return;
    updateLayer(id, {
      x: Number(((activeTemplate.widthPt - layer.width) / 2).toFixed(2)),
      y: Number(((activeTemplate.heightPt - layer.height) / 2).toFixed(2)),
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    });
  };

  const handleCenterLayer = (id: string, axis: 'x' | 'y') => {
    if (!activeTemplate) return;
    const layer = effectiveLayers.find((l) => l.id === id);
    if (!layer) return;
    if (axis === 'x') {
      updateLayer(id, {
        x: Number(((activeTemplate.widthPt - layer.width) / 2).toFixed(2)),
      });
    } else {
      updateLayer(id, {
        y: Number(((activeTemplate.heightPt - layer.height) / 2).toFixed(2)),
      });
    }
  };

  // CSV actions
  const handleImportCsv = (dataset: CsvDataset) => {
    setProject((curr) => (curr ? { ...curr, csv: dataset } : curr));
    setActiveRecipientIndex(0);
  };

  const handleUpdateCsvCell = (rowId: string, column: string, value: string) => {
    setProject((curr) => {
      if (!curr) return curr;
      return {
        ...curr,
        csv: {
          ...curr.csv,
          rows: curr.csv.rows.map((r) =>
            r.id === rowId ? { ...r, data: { ...r.data, [column]: value } } : r,
          ),
        },
      };
    });
  };

  const handleToggleRowSelection = (rowId: string) => {
    setProject((curr) => {
      if (!curr) return curr;
      return {
        ...curr,
        csv: {
          ...curr.csv,
          rows: curr.csv.rows.map((r) =>
            r.id === rowId ? { ...r, selected: !r.selected } : r,
          ),
        },
      };
    });
  };

  const handleToggleAllSelection = (selected: boolean) => {
    setProject((curr) => {
      if (!curr) return curr;
      return {
        ...curr,
        csv: {
          ...curr.csv,
          rows: curr.csv.rows.map((r) => ({ ...r, selected })),
        },
      };
    });
  };

  const handleAddCsvRow = () => {
    setProject((curr) => {
      if (!curr) return curr;
      const emptyData: Record<string, string> = {};
      for (const h of curr.csv.headers) {
        emptyData[h] = '';
      }
      const newRow = {
        id: `row_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        selected: true,
        data: emptyData,
      };
      return {
        ...curr,
        csv: {
          ...curr.csv,
          rows: [...curr.csv.rows, newRow],
        },
      };
    });
  };

  const handleDeleteCsvRow = (rowId: string) => {
    setProject((curr) => {
      if (!curr) return curr;
      const nextRows = curr.csv.rows.filter((r) => r.id !== rowId);
      return {
        ...curr,
        csv: {
          ...curr.csv,
          rows: nextRows,
        },
      };
    });
    setActiveRecipientIndex((idx) => Math.max(0, idx - 1));
  };

  const handleClearAllCsv = () => {
    setProject((curr) => {
      if (!curr) return curr;
      pushHistory(curr, true);
      return {
        ...curr,
        csv: {
          fileName: 'No CSV loaded',
          headers: [],
          rows: [],
          importedAt: Date.now(),
        },
      };
    });
    setActiveRecipientIndex(0);
    showToast('All CSV data deleted. Click Undo to restore.');
  };

  const handleAddCsvColumn = (name: string) => {
    setProject((curr) => {
      if (!curr || curr.csv.headers.includes(name)) return curr;
      return {
        ...curr,
        csv: {
          ...curr.csv,
          headers: [...curr.csv.headers, name],
          rows: curr.csv.rows.map((r) => ({
            ...r,
            data: { ...r.data, [name]: '' },
          })),
        },
      };
    });
  };

  // Font operations
  const handleRequestLocalFonts = async () => {
    const [bundledInter, localEntries] = await Promise.all([
      fontRegistry.loadBundledStaticInterFonts(),
      fontRegistry.queryInstalledLocalFonts(),
    ]);
    setLocalFontsLoaded(true);
    setFonts((prev) => {
      const custom = prev.filter(
        (f) => f.source === 'custom' && !f.id.startsWith('bundled_'),
      );
      const system = getStandardSystemFontEntries();
      return [...bundledInter, ...custom, ...localEntries, ...system];
    });
    showToast(`Loaded ${localEntries.length} installed system font variants.`);
  };

  const inspectFontIfLocal = useCallback(async (fontId: string | null) => {
    if (!fontId || !fontId.startsWith('local_')) return;
    try {
      const res = await fontRegistry.inspectLocalFontById(fontId);
      if (!res.embeddable || res.warning) {
        setFonts((prev) =>
          prev.map((f) =>
            f.id === fontId
              ? { ...f, embeddable: res.embeddable, embedWarning: res.warning }
              : f,
          ),
        );
      }
    } catch {
      // Ignore inspection error
    }
  }, []);

  const handleUploadFontFile = async (file: File) => {
    const entry = await fontRegistry.registerCustomFontFile(file);
    setFonts((prev) => [entry, ...prev]);
    if (selectedLayerId) {
      updateLayer(selectedLayerId, {
        fontFamily: entry.family,
        fontId: entry.id,
      });
    }
    if (entry.embedWarning) {
      showToast(entry.embedWarning);
    } else {
      showToast(`Uploaded font "${entry.family}".`);
    }
  };

  const handleDeleteCustomFont = async (id: string) => {
    await fontRegistry.removeCustomFont(id);
    setFonts((prev) => prev.filter((f) => f.id !== id));
  };

  const handleUpdateManualLayerValue = useCallback(
    (layerId: string, value: string) => {
      setProject((curr) => {
        if (!curr) return curr;
        const tplId = curr.activeTemplateId;
        const targetTpl = curr.templates.find((t) => t.id === tplId);
        const targetLayer = targetTpl?.layers.find((l) => l.id === layerId);
        const nextManualData = { ...(curr.manualData ?? {}) };
        if (targetLayer?.csvColumn) {
          nextManualData[targetLayer.csvColumn] = value;
        }
        return {
          ...curr,
          manualData: nextManualData,
          templates: curr.templates.map((tpl) => {
            if (tpl.id !== tplId) return tpl;
            return {
              ...tpl,
              updatedAt: Date.now(),
              layers: tpl.layers.map((l) =>
                l.id === layerId ? { ...l, manualText: value } : l,
              ),
            };
          }),
        };
      });
    },
    [],
  );

  const handleCommitLayerTextChange = useCallback(
    (layerId: string, newText: string) => {
      setProject((curr) => {
        if (!curr) return curr;
        const tplId = curr.activeTemplateId;
        const tpl = curr.templates.find((t) => t.id === tplId);
        const layer = tpl?.layers.find((l) => l.id === layerId);
        if (!layer) return curr;

        const currRow =
          curr.csv.rows.length > 0
            ? curr.csv.rows[
                Math.max(
                  0,
                  Math.min(activeRecipientIndex, curr.csv.rows.length - 1),
                )
              ]
            : undefined;

        if (!currRow) {
          // Manual (no-CSV) editing directly on the canvas
          if (layer.mode === 'static') {
            return {
              ...curr,
              templates: curr.templates.map((t) =>
                t.id === tplId
                  ? {
                      ...t,
                      updatedAt: Date.now(),
                      layers: t.layers.map((l) =>
                        l.id === layerId ? { ...l, text: newText } : l,
                      ),
                    }
                  : t,
              ),
            };
          }
          const nextManualData = { ...(curr.manualData ?? {}) };
          if (layer.csvColumn) {
            nextManualData[layer.csvColumn] = newText;
          }
          return {
            ...curr,
            manualData: nextManualData,
            templates: curr.templates.map((t) =>
              t.id === tplId
                ? {
                    ...t,
                    updatedAt: Date.now(),
                    layers: t.layers.map((l) =>
                      l.id === layerId ? { ...l, manualText: newText } : l,
                    ),
                  }
                : t,
            ),
          };
        }

        // CSV row active
        if (layer.mode === 'static') {
          return {
            ...curr,
            templates: curr.templates.map((t) =>
              t.id === tplId
                ? {
                    ...t,
                    updatedAt: Date.now(),
                    layers: t.layers.map((l) =>
                      l.id === layerId ? { ...l, text: newText } : l,
                    ),
                  }
                : t,
            ),
          };
        }

        if (
          layer.csvColumn &&
          layer.text.trim() === `{{${layer.csvColumn}}}`
        ) {
          return {
            ...curr,
            csv: {
              ...curr.csv,
              rows: curr.csv.rows.map((r) =>
                r.id === currRow.id
                  ? { ...r, data: { ...r.data, [layer.csvColumn!]: newText } }
                  : r,
              ),
            },
          };
        }

        const tplOverrides = { ...(curr.recipientOverrides[tplId] ?? {}) };
        const rowOverrides = { ...(tplOverrides[currRow.id] ?? {}) };
        rowOverrides[layerId] = {
          ...(rowOverrides[layerId] ?? {}),
          mode: 'static',
          text: newText,
        };
        tplOverrides[currRow.id] = rowOverrides;
        return {
          ...curr,
          recipientOverrides: {
            ...curr.recipientOverrides,
            [tplId]: tplOverrides,
          },
        };
      });
    },
    [activeRecipientIndex],
  );

  // Export actions
  const handleDownloadCurrentPdf = async (
    filename: string,
    quality: ExportQuality,
  ) => {
    if (!project || !activeTemplate) return;
    const bytes = templateBytesMap[activeTemplate.id];
    if (!bytes) {
      showToast('Template binary is missing. Re-upload the template.');
      return;
    }
    const { bytes: pdfBytes, warnings } = await generateSingleCertificatePdf(
      activeTemplate,
      bytes,
      activeRow,
      project.recipientOverrides,
      fonts,
      quality,
      project.manualData,
    );
    const finalName = filename.trim().toLowerCase().endsWith('.pdf')
      ? filename.trim()
      : `${filename.trim() || 'Certificate'}.pdf`;
    triggerBlobDownload(
      new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }),
      finalName,
    );
    if (warnings.length > 0) {
      showToast(warnings[0]);
    }
  };

  const handleStartBulkExport = async (
    mode: ExportMode,
    onlyIndices?: number[],
  ) => {
    if (!project || !activeTemplate) return;
    setExportModalOpen(false);

    if (mode === 'current') {
      setCurrentPdfModalOpen(true);
      return;
    }

    const bytes = templateBytesMap[activeTemplate.id];
    if (!bytes) {
      showToast('Template binary is missing.');
      return;
    }

    const indices =
      onlyIndices ??
      (mode === 'selected'
        ? project.csv.rows
            .map((r, i) => (r.selected ? i : -1))
            .filter((i) => i >= 0)
        : project.csv.rows.map((_, i) => i));

    if (indices.length === 0) {
      showToast('No recipients selected for export.');
      return;
    }

    lastBulkModeRef.current = mode;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    await runBulkCertificateExport({
      mode,
      template: activeTemplate,
      templateBytes: bytes,
      rows: project.csv.rows,
      overrides: project.recipientOverrides,
      availableFonts: fonts,
      exportSettings: project.exportSettings,
      onlyIndices: indices,
      onProgress: (p) => setProgress(p),
      signal: controller.signal,
    });
  };

  // Project Management
  const handleCreateNewProject = async (name: string) => {
    const { templates, assets } = await createPlaceholderTemplates();
    for (const a of assets) {
      await saveTemplateAsset(a.templateId, a.bytes);
    }
    const nextProj = createProjectRecord(name, templates, createSampleDataset());
    await saveProject(nextProj);
    await setMeta('lastProjectId', nextProj.id);

    const bytesObj: Record<string, Uint8Array> = {};
    const prevObj: Record<string, string> = {};
    const thumbObj: Record<string, string> = {};
    for (const a of assets) {
      bytesObj[a.templateId] = a.bytes;
      if (a.previewDataUrl) prevObj[a.templateId] = a.previewDataUrl;
      if (a.thumbnailDataUrl) thumbObj[a.templateId] = a.thumbnailDataUrl;
    }
    setTemplateBytesMap((prev) => ({ ...prev, ...bytesObj }));
    setPreviewsMap((prev) => ({ ...prev, ...prevObj }));
    setThumbnailsMap((prev) => ({ ...prev, ...thumbObj }));

    setProject(nextProj);
    setAllProjects((prev) => [nextProj, ...prev]);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedLayerId(templates[0]?.layers[0]?.id ?? null);
    setActiveRecipientIndex(0);
    setProjectModalOpen(false);
  };

  const handleSaveCurrentNow = async () => {
    if (!project) return;
    setSaveStatus('saving');
    const updated = { ...project, updatedAt: Date.now() };
    await saveProject(updated);
    await setMeta('lastProjectId', updated.id);
    setProject(updated);
    setSaveStatus('saved');
    showToast('Project saved locally.');
  };

  const handleRenameProject = async (id: string, name: string) => {
    const target = allProjects.find((p) => p.id === id);
    if (!target) return;
    const updated = { ...target, name, updatedAt: Date.now() };
    await saveProject(updated);
    setAllProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
    if (project?.id === id) {
      setProject(updated);
    }
  };

  const handleDuplicateProject = async (id: string) => {
    const src = allProjects.find((p) => p.id === id);
    if (!src) return;
    const now = Date.now();
    const clonedTemplates: CertificateTemplate[] = [];
    for (const tpl of src.templates) {
      const newTplId = `template_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const bytes = await getTemplateAsset(tpl.id);
      if (bytes) {
        await saveTemplateAsset(newTplId, bytes);
      }
      clonedTemplates.push({
        ...structuredClone(tpl),
        id: newTplId,
      });
    }

    const dup: ProjectData = {
      ...structuredClone(src),
      id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
      name: `${src.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
      templates: clonedTemplates,
      activeTemplateId: clonedTemplates[0]?.id ?? '',
      recipientOverrides: {},
    };
    await saveProject(dup);
    setAllProjects((prev) => [dup, ...prev]);
  };

  const handleOpenProject = async (id: string) => {
    const target = allProjects.find((p) => p.id === id);
    if (!target) return;
    await hydrateTemplateAssets(target.templates);
    await setMeta('lastProjectId', target.id);
    setProject(target);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedLayerId(
      target.templates.find((t) => t.id === target.activeTemplateId)?.layers[0]
        ?.id ?? null,
    );
    setActiveRecipientIndex(0);
  };

  const handleDeleteProject = async (id: string) => {
    if (allProjects.length <= 1) return;
    await deleteProject(id);
    const remaining = allProjects.filter((p) => p.id !== id);
    setAllProjects(remaining);
    if (project?.id === id && remaining[0]) {
      await handleOpenProject(remaining[0].id);
    }
  };

  const handleExportProjectJson = () => {
    if (!project) return;
    const payload = JSON.stringify(project, null, 2);
    triggerBlobDownload(
      new Blob([payload], { type: 'application/json' }),
      `${project.name.replace(/\s+/g, '_')}_settings.json`,
    );
  };

  const handleImportProjectJson = async (file: File) => {
    const text = await file.text();
    const parsed = JSON.parse(text) as ProjectData;
    if (!parsed || !Array.isArray(parsed.templates) || !parsed.csv) {
      throw new Error('Invalid project settings JSON file.');
    }

    const now = Date.now();
    // Ensure template assets exist in IndexedDB; fall back to placeholders if missing
    const { templates: placeholders, assets: placeholderAssets } =
      await createPlaceholderTemplates();
    const fixedTemplates: CertificateTemplate[] = [];

    for (let i = 0; i < parsed.templates.length; i++) {
      const tpl = parsed.templates[i];
      const existingBytes = await getTemplateAsset(tpl.id);
      if (existingBytes) {
        fixedTemplates.push(tpl);
      } else {
        const fallbackAsset = placeholderAssets[i % placeholderAssets.length];
        const fallbackTpl = placeholders[i % placeholders.length];
        const newId = `template_${now}_${i}`;
        await saveTemplateAsset(newId, fallbackAsset.bytes);
        fixedTemplates.push({
          ...tpl,
          id: newId,
          mimeType: fallbackTpl.mimeType,
          widthPt: fallbackTpl.widthPt,
          heightPt: fallbackTpl.heightPt,
        });
      }
    }

    const imported: ProjectData = {
      ...parsed,
      id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
      name: `${parsed.name || 'Imported Project'}`,
      createdAt: now,
      updatedAt: now,
      templates: fixedTemplates,
      activeTemplateId: fixedTemplates[0]?.id ?? '',
    };

    await saveProject(imported);
    await hydrateTemplateAssets(imported.templates);
    await setMeta('lastProjectId', imported.id);
    setProject(imported);
    setAllProjects((prev) => [imported, ...prev]);
    setProjectModalOpen(false);
    showToast('Project settings imported.');
  };

  const handleResetEntireProject = async () => {
    await clearAllStorage();
    const { templates, assets } = await createPlaceholderTemplates();
    for (const a of assets) {
      await saveTemplateAsset(a.templateId, a.bytes);
    }
    const fresh = createProjectRecord(
      'Certificate Project 01',
      templates,
      createSampleDataset(),
    );
    await saveProject(fresh);
    await setMeta('lastProjectId', fresh.id);

    const bytesObj: Record<string, Uint8Array> = {};
    const prevObj: Record<string, string> = {};
    const thumbObj: Record<string, string> = {};
    for (const a of assets) {
      bytesObj[a.templateId] = a.bytes;
      if (a.previewDataUrl) prevObj[a.templateId] = a.previewDataUrl;
      if (a.thumbnailDataUrl) thumbObj[a.templateId] = a.thumbnailDataUrl;
    }
    setTemplateBytesMap(bytesObj);
    setPreviewsMap(prevObj);
    setThumbnailsMap(thumbObj);
    setFonts(getStandardSystemFontEntries());
    setProject(fresh);
    setAllProjects([fresh]);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedLayerId(templates[0]?.layers[0]?.id ?? null);
    setActiveRecipientIndex(0);
    setProjectModalOpen(false);
    showToast('Workspace reset to defaults.');
  };

  if (loading) {
    return (
      <div className="h-[100dvh] w-full flex items-center justify-center bg-white dark:bg-neutral-950 text-xs text-neutral-600 dark:text-neutral-400">
        Loading workspace...
      </div>
    );
  }

  if (bootstrapError || !project || !activeTemplate) {
    return (
      <div className="h-[100dvh] w-full flex flex-col items-center justify-center gap-3 p-6 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50 text-center">
        <div className="text-sm font-semibold">
          Unable to load workspace from local storage
        </div>
        {bootstrapError && (
          <div className="text-xs text-neutral-600 dark:text-neutral-400 max-w-md font-mono">
            {bootstrapError}
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            setBootstrapError(null);
            setLoading(true);
            void handleResetEntireProject().finally(() => setLoading(false));
          }}
          className="px-4 py-2 text-xs font-medium rounded-lg bg-neutral-950 text-white dark:bg-white dark:text-neutral-950"
        >
          Reset &amp; Recover Workspace
        </button>
      </div>
    );
  }

  const recipientLabel =
    activeRow?.data['Name'] ||
    (activeRow ? Object.values(activeRow.data)[0] : '') ||
    `Recipient ${activeRecipientIndex + 1}`;
  const selectedCount = project.csv.rows.filter((r) => r.selected).length;
  const showLeftMobile =
    mobileSection === 'templates' ||
    mobileSection === 'csv' ||
    mobileSection === 'layers';

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50 overflow-hidden">
      <TopBar
        projectName={project.name}
        saveStatus={saveStatus}
        theme={theme}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        hasTemplate={Boolean(activeTemplate)}
        hasRecipients={project.csv.rows.length > 0}
        selectedCount={selectedCount}
        onToggleTheme={() =>
          setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
        }
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenProjects={() => setProjectModalOpen(true)}
        onSaveProject={() => void handleSaveCurrentNow()}
        onExportCurrent={() => setCurrentPdfModalOpen(true)}
        onOpenExportModal={() => setExportModalOpen(true)}
      />

      {/* Mobile Workspace Switcher (< 1024px) */}
      <nav
        aria-label="Mobile workspace sections"
        className="lg:hidden shrink-0 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          {(
            [
              { id: 'canvas', label: 'Canvas' },
              { id: 'templates', label: 'Templates' },
              { id: 'csv', label: `CSV (${project.csv.rows.length})` },
              { id: 'layers', label: 'Layers' },
              { id: 'style', label: 'Style' },
            ] as const
          ).map((item) => {
            const active = mobileSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMobileSection(item.id);
                  if (
                    item.id === 'templates' ||
                    item.id === 'csv' ||
                    item.id === 'layers'
                  ) {
                    setLeftTab(item.id);
                  }
                }}
                className={`py-1.5 px-1 text-[11px] font-medium rounded-md truncate transition-all ${
                  active
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
                    : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="flex-1 flex min-h-0 overflow-hidden relative">
        <LeftPanel
          className={`${
            showLeftMobile ? 'flex w-full flex-1' : 'hidden'
          } lg:flex lg:w-[320px] xl:w-[336px] lg:flex-none shrink-0 lg:border-r border-neutral-200/90 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950 flex-col min-h-0`}
          activeTab={leftTab}
          onChangeTab={(tab) => {
            setLeftTab(tab);
            setMobileSection(tab);
          }}
          templates={project.templates}
          activeTemplateId={activeTemplate.id}
          thumbnails={thumbnailsMap}
          onSelectTemplate={(id) => {
            handleSelectTemplate(id);
            setMobileSection('canvas');
          }}
          onUploadNewTemplate={handleUploadNewTemplate}
          onReplaceTemplate={handleReplaceTemplate}
          onRenameTemplate={handleRenameTemplate}
          onDeleteTemplate={(id) => void handleDeleteTemplate(id)}
          csv={project.csv}
          activeRecipientIndex={activeRecipientIndex}
          onImportCsv={handleImportCsv}
          onUpdateCell={handleUpdateCsvCell}
          onToggleRowSelection={handleToggleRowSelection}
          onToggleAllSelection={handleToggleAllSelection}
          onAddRow={handleAddCsvRow}
          onDeleteRow={handleDeleteCsvRow}
          onClearAllCsv={handleClearAllCsv}
          onPreviewRow={(idx) => {
            setActiveRecipientIndex(idx);
            setMobileSection('canvas');
          }}
          onOpenExpandedTable={() => setCsvModalOpen(true)}
          layers={effectiveLayers}
          selectedLayerId={selectedLayerId}
          recipientOverrideLayerIds={recipientOverrideLayerIds}
          onSelectLayer={(id) => {
            setSelectedLayerId(id);
            setMobileSection('style');
          }}
          onAddStaticLayer={handleAddStaticLayer}
          onAddDynamicLayer={handleAddDynamicLayer}
          onToggleVisibility={(id) => {
            const target = effectiveLayers.find((l) => l.id === id);
            if (target) updateLayer(id, { visible: !target.visible });
          }}
          onToggleLock={(id) => {
            const target = effectiveLayers.find((l) => l.id === id);
            if (target) updateLayer(id, { locked: !target.locked });
          }}
          onDuplicateLayer={handleDuplicateLayer}
          onDeleteLayer={handleDeleteLayer}
          onMoveLayerOrder={handleMoveLayerOrder}
        />

        <CertificateCanvas
          className={`${
            mobileSection === 'canvas' ? 'flex flex-1' : 'hidden'
          } lg:flex lg:flex-1`}
          template={activeTemplate}
          previewDataUrl={previewsMap[activeTemplate.id]}
          layers={effectiveLayers}
          rowData={activeRow?.data}
          manualData={project.manualData}
          selectedLayerId={selectedLayerId}
          zoom={zoom}
          fitMode={fitMode}
          showRulers={project.showRulers}
          showGrid={project.showGrid}
          gridSize={project.gridSize}
          snapToCenter={project.snapToCenter}
          snapToGuides={project.snapToGuides}
          fullscreen={fullscreen}
          onComputedFitZoom={(z) => setZoom(z)}
          onSelectLayer={setSelectedLayerId}
          onCommitLayerMoveOrResize={(id, patch) => updateLayer(id, patch)}
          onCommitLayerTextChange={handleCommitLayerTextChange}
          onExitFullscreen={() => setFullscreen(false)}
          onPrevRecipient={() =>
            setActiveRecipientIndex((i) => Math.max(0, i - 1))
          }
          onNextRecipient={() =>
            setActiveRecipientIndex((i) =>
              Math.min(project.csv.rows.length - 1, i + 1),
            )
          }
          recipientCounterText={`${activeRecipientIndex + 1} / ${project.csv.rows.length} (${recipientLabel})`}
        />

        {mobileSection === 'canvas' && selectedEffectiveLayer && !fullscreen && (
          <button
            type="button"
            onClick={() => setMobileSection('style')}
            className="lg:hidden absolute bottom-3 right-3 z-20 px-3 py-1.5 text-xs font-medium rounded-lg bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-lg border border-neutral-800 dark:border-neutral-200"
          >
            Edit: {selectedEffectiveLayer.name}
          </button>
        )}

        <RightPanel
          className={`${
            mobileSection === 'style' ? 'flex w-full flex-1' : 'hidden'
          } lg:flex lg:w-[320px] xl:w-[336px] lg:flex-none shrink-0 lg:border-l border-neutral-200/90 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950 overflow-y-auto p-3.5 flex-col gap-3`}
          template={activeTemplate}
          layer={selectedEffectiveLayer}
          csvHeaders={project.csv.headers}
          hasRecipient={Boolean(activeRow)}
          recipientLabel={recipientLabel}
          manualData={project.manualData}
          editScope={editScope}
          hasRecipientOverrideForLayer={
            selectedEffectiveLayer
              ? recipientOverrideLayerIds.has(selectedEffectiveLayer.id)
              : false
          }
          fonts={fonts}
          localFontsLoaded={localFontsLoaded}
          localFontsSupported={fontRegistry.isLocalFontAccessSupported()}
          showRulers={project.showRulers}
          showGrid={project.showGrid}
          gridSize={project.gridSize}
          snapToCenter={project.snapToCenter}
          snapToGuides={project.snapToGuides}
          onChangeEditScope={setEditScope}
          onResetRecipientOverride={handleResetRecipientOverride}
          onUpdateLayer={(id, patch) => {
            updateLayer(id, patch);
            if (patch.fontId) {
              void inspectFontIfLocal(patch.fontId);
            }
          }}
          onUpdateManualLayerValue={handleUpdateManualLayerValue}
          onResetLayerPosition={handleResetLayerPosition}
          onCenterLayer={handleCenterLayer}
          onDuplicateLayer={handleDuplicateLayer}
          onDeleteLayer={handleDeleteLayer}
          onRequestLocalFonts={handleRequestLocalFonts}
          onUploadFontFile={handleUploadFontFile}
          onDeleteCustomFont={handleDeleteCustomFont}
          onToggleRulers={() =>
            setProject((c) => (c ? { ...c, showRulers: !c.showRulers } : c))
          }
          onToggleGrid={() =>
            setProject((c) => (c ? { ...c, showGrid: !c.showGrid } : c))
          }
          onChangeGridSize={(gridSize) =>
            setProject((c) => (c ? { ...c, gridSize } : c))
          }
          onToggleSnapToCenter={() =>
            setProject((c) =>
              c ? { ...c, snapToCenter: !c.snapToCenter } : c,
            )
          }
          onToggleSnapToGuides={() =>
            setProject((c) =>
              c ? { ...c, snapToGuides: !c.snapToGuides } : c,
            )
          }
          onAddStaticLayer={handleAddStaticLayer}
          onAddDynamicLayer={handleAddDynamicLayer}
        />
      </main>

      <div className={mobileSection === 'canvas' ? 'block' : 'hidden lg:block'}>
        <BottomBar
          rows={project.csv.rows}
          activeRecipientIndex={activeRecipientIndex}
          zoom={zoom}
          fitMode={fitMode}
          showRulers={project.showRulers}
          showGrid={project.showGrid}
          snapToCenter={project.snapToCenter}
          onPrevRecipient={() =>
            setActiveRecipientIndex((i) => Math.max(0, i - 1))
          }
          onNextRecipient={() =>
            setActiveRecipientIndex((i) =>
              Math.min(project.csv.rows.length - 1, i + 1),
            )
          }
          onSelectRecipientIndex={(idx) => setActiveRecipientIndex(idx)}
          onZoomIn={() => {
            setFitMode(false);
            setZoom((z) => Math.min(3, Number((z + 0.1).toFixed(2))));
          }}
          onZoomOut={() => {
            setFitMode(false);
            setZoom((z) => Math.max(0.15, Number((z - 0.1).toFixed(2))));
          }}
          onSetZoom100={() => {
            setFitMode(false);
            setZoom(1);
          }}
          onFitToScreen={() => setFitMode(true)}
          onToggleFullscreen={() => setFullscreen(true)}
          onToggleRulers={() =>
            setProject((c) => (c ? { ...c, showRulers: !c.showRulers } : c))
          }
          onToggleGrid={() =>
            setProject((c) => (c ? { ...c, showGrid: !c.showGrid } : c))
          }
          onToggleSnapToCenter={() =>
            setProject((c) =>
              c ? { ...c, snapToCenter: !c.snapToCenter } : c,
            )
          }
        />
      </div>

      <CurrentPdfModal
        open={currentPdfModalOpen}
        template={activeTemplate}
        templateBytes={templateBytesMap[activeTemplate.id]}
        defaultFilename={buildCurrentCertificateFilename(
          effectiveLayers,
          activeRow?.data,
          project.manualData,
          project.exportSettings,
          activeRecipientIndex,
        )}
        quality={project.exportSettings.quality}
        onChangeQuality={(quality) =>
          setProject((curr) =>
            curr
              ? {
                  ...curr,
                  exportSettings: { ...curr.exportSettings, quality },
                }
              : curr,
          )
        }
        onDownload={handleDownloadCurrentPdf}
        onClose={() => setCurrentPdfModalOpen(false)}
      />

      <ExportModal
        open={exportModalOpen}
        template={activeTemplate}
        templateBytes={templateBytesMap[activeTemplate.id]}
        rows={project.csv.rows}
        activeRecipientIndex={activeRecipientIndex}
        exportSettings={project.exportSettings}
        availableFonts={fonts}
        onChangeExportSettings={(patch) =>
          setProject((curr) =>
            curr
              ? {
                  ...curr,
                  exportSettings: { ...curr.exportSettings, ...patch },
                }
              : curr,
          )
        }
        onStartExport={(mode) => void handleStartBulkExport(mode)}
        onClose={() => setExportModalOpen(false)}
      />

      <ProgressModal
        progress={progress}
        onCancel={() => abortControllerRef.current?.abort()}
        onRetryFailed={() => {
          if (progress && progress.failedIndices.length > 0) {
            void handleStartBulkExport(
              lastBulkModeRef.current,
              progress.failedIndices,
            );
          }
        }}
        onClose={() => setProgress(null)}
      />

      <ProjectModal
        open={projectModalOpen}
        currentProject={project}
        projects={allProjects}
        onClose={() => setProjectModalOpen(false)}
        onCreateNewProject={handleCreateNewProject}
        onSaveCurrentProject={handleSaveCurrentNow}
        onRenameProject={handleRenameProject}
        onDuplicateProject={handleDuplicateProject}
        onOpenProject={handleOpenProject}
        onDeleteProject={handleDeleteProject}
        onExportProjectJson={handleExportProjectJson}
        onImportProjectJson={handleImportProjectJson}
        onResetEntireProject={handleResetEntireProject}
      />

      <CsvTableModal
        open={csvModalOpen}
        csv={project.csv}
        activeRecipientIndex={activeRecipientIndex}
        onClose={() => setCsvModalOpen(false)}
        onUpdateCell={handleUpdateCsvCell}
        onToggleRowSelection={handleToggleRowSelection}
        onToggleAllSelection={handleToggleAllSelection}
        onAddRow={handleAddCsvRow}
        onDeleteRow={handleDeleteCsvRow}
        onClearAllCsv={handleClearAllCsv}
        onAddColumn={handleAddCsvColumn}
        onPreviewRow={(idx) => setActiveRecipientIndex(idx)}
      />

      {toastMessage && (
        <div className="fixed bottom-14 right-4 z-50 max-w-sm px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-xs shadow-lg">
          {toastMessage}
        </div>
      )}
    </div>
  );
}

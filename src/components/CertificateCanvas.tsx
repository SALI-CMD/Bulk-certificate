import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Canvas,
  FabricImage,
  Line,
  Rect,
  Textbox,
  type FabricObject,
} from 'fabric';
import type { CertificateTemplate, TextLayer } from '../types';
import { createCanvasTextMeasurer, computeFittedTextLayout } from '../utils/textLayout';
import { resolveLayerText } from '../utils/textUtils';

interface CertificateCanvasProps {
  className?: string;
  template: CertificateTemplate;
  previewDataUrl: string | undefined;
  layers: TextLayer[];
  rowData: Record<string, string> | undefined;
  manualData?: Record<string, string>;
  selectedLayerId: string | null;
  zoom: number;
  fitMode: boolean;
  showRulers: boolean;
  showGrid: boolean;
  gridSize: number;
  snapToCenter: boolean;
  snapToGuides: boolean;
  fullscreen: boolean;
  onComputedFitZoom: (fitZoom: number) => void;
  onSelectLayer: (layerId: string | null) => void;
  onCommitLayerMoveOrResize: (
    layerId: string,
    patch: Partial<TextLayer>,
  ) => void;
  onCommitLayerTextChange: (layerId: string, newText: string) => void;
  onExitFullscreen: () => void;
  onPrevRecipient: () => void;
  onNextRecipient: () => void;
  recipientCounterText: string;
}

class StyledTextbox extends Textbox {
  customWordSpacing = 0;

  override _renderTextCommon(
    ctx: CanvasRenderingContext2D,
    method: 'fillText' | 'strokeText',
  ) {
    const anyCtx = ctx as CanvasRenderingContext2D & { wordSpacing?: string };
    const prev = anyCtx.wordSpacing;
    if ('wordSpacing' in ctx) {
      anyCtx.wordSpacing = `${this.customWordSpacing || 0}px`;
    }
    try {
      super._renderTextCommon(ctx, method);
    } finally {
      if ('wordSpacing' in ctx && prev !== undefined) {
        anyCtx.wordSpacing = prev;
      }
    }
  }
}

interface LayerCanvasMeta {
  layerId: string;
  offsetY: number;
  rotation: number;
  baseScaleX: number;
  baseScaleY: number;
}

export function CertificateCanvas({
  className,
  template,
  previewDataUrl,
  layers,
  rowData,
  manualData,
  selectedLayerId,
  zoom,
  fitMode,
  showRulers,
  showGrid,
  gridSize,
  snapToCenter,
  snapToGuides,
  fullscreen,
  onComputedFitZoom,
  onSelectLayer,
  onCommitLayerMoveOrResize,
  onCommitLayerTextChange,
  onExitFullscreen,
  onPrevRecipient,
  onNextRecipient,
  recipientCounterText,
}: CertificateCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const fabricRef = useRef<Canvas | null>(null);
  const bgImageRef = useRef<FabricImage | null>(null);
  const bgUrlRef = useRef<string | undefined>(undefined);
  const guideLinesRef = useRef<Line[]>([]);
  const metaMapRef = useRef<Map<FabricObject, LayerCanvasMeta>>(new Map());
  const syncingRef = useRef(false);

  const layersRef = useRef(layers);
  layersRef.current = layers;
  const templateRef = useRef(template);
  templateRef.current = template;
  const snapRef = useRef({ snapToCenter, snapToGuides, showGrid, gridSize });
  snapRef.current = { snapToCenter, snapToGuides, showGrid, gridSize };
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const onSelectLayerRef = useRef(onSelectLayer);
  onSelectLayerRef.current = onSelectLayer;
  const onCommitRef = useRef(onCommitLayerMoveOrResize);
  onCommitRef.current = onCommitLayerMoveOrResize;
  const onCommitTextRef = useRef(onCommitLayerTextChange);
  onCommitTextRef.current = onCommitLayerTextChange;
  const editingLayerIdRef = useRef<string | null>(null);

  const [canvasTick, setCanvasTick] = useState(0);
  const [bgLoadedTick, setBgLoadedTick] = useState(0);
  const [editExitTick, setEditExitTick] = useState(0);

  const computeAndReportFit = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    if (container.clientWidth < 40 || container.clientHeight < 40) return;
    const pad = fullscreen ? 32 : showRulers ? 48 : 28;
    const availW = Math.max(120, container.clientWidth - pad);
    const availH = Math.max(120, container.clientHeight - pad);
    const fit = Math.min(availW / template.widthPt, availH / template.heightPt);
    const clamped = Math.max(0.15, Math.min(3, Number(fit.toFixed(3))));
    onComputedFitZoom(clamped);
  }, [fullscreen, showRulers, template.widthPt, template.heightPt, onComputedFitZoom]);

  useEffect(() => {
    if (!fitMode && !fullscreen) return;
    computeAndReportFit();
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => computeAndReportFit());
    observer.observe(el);
    return () => observer.disconnect();
  }, [fitMode, fullscreen, computeAndReportFit]);

  // Initialize Fabric canvas once
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    host.innerHTML = '';
    const el = document.createElement('canvas');
    host.appendChild(el);

    const canvas = new Canvas(el, {
      selection: false,
      preserveObjectStacking: true,
      backgroundColor: '#ffffff',
    });
    fabricRef.current = canvas;
    bgImageRef.current = null;
    bgUrlRef.current = undefined;
    setCanvasTick((t) => t + 1);

    const clearGuides = () => {
      for (const line of guideLinesRef.current) {
        canvas.remove(line);
      }
      guideLinesRef.current = [];
    };

    const addGuideLine = (x1: number, y1: number, x2: number, y2: number) => {
      const line = new Line([x1, y1, x2, y2], {
        stroke: '#111111',
        strokeWidth: 1 / Math.max(0.25, zoomRef.current),
        strokeDashArray: [4, 4],
        selectable: false,
        evented: false,
        excludeFromExport: true,
      });
      guideLinesRef.current.push(line);
      canvas.add(line);
    };

    canvas.on('selection:created', (opt) => {
      if (syncingRef.current) return;
      const obj = opt.selected?.[0];
      const meta = obj ? metaMapRef.current.get(obj) : undefined;
      onSelectLayerRef.current(meta?.layerId ?? null);
    });

    canvas.on('selection:updated', (opt) => {
      if (syncingRef.current) return;
      const obj = opt.selected?.[0];
      const meta = obj ? metaMapRef.current.get(obj) : undefined;
      onSelectLayerRef.current(meta?.layerId ?? null);
    });

    canvas.on('selection:cleared', () => {
      if (syncingRef.current) return;
      onSelectLayerRef.current(null);
    });

    canvas.on('object:moving', (opt) => {
      const target = opt.target;
      if (!target) return;
      const meta = metaMapRef.current.get(target);
      if (!meta) return;

      clearGuides();
      const tpl = templateRef.current;
      const { snapToCenter: doCenter, snapToGuides: doGuides, showGrid: gridOn, gridSize: gSize } =
        snapRef.current;
      const threshold = 6 / Math.max(0.25, zoomRef.current);

      const theta = (meta.rotation * Math.PI) / 180;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const layer = layersRef.current.find((l) => l.id === meta.layerId);
      if (!layer) return;

      let boxX = (target.left ?? 0) + meta.offsetY * sinT;
      let boxY = (target.top ?? 0) - meta.offsetY * cosT;
      const boxW = layer.width;
      const boxH = layer.height;

      if (gridOn && gSize > 0) {
        const gx = Math.round(boxX / gSize) * gSize;
        const gy = Math.round(boxY / gSize) * gSize;
        if (Math.abs(boxX - gx) < threshold * 0.6) boxX = gx;
        if (Math.abs(boxY - gy) < threshold * 0.6) boxY = gy;
      }

      const centerX = boxX + boxW / 2;
      const centerY = boxY + boxH / 2;

      if (doCenter) {
        const tplCenterX = tpl.widthPt / 2;
        const tplCenterY = tpl.heightPt / 2;
        if (Math.abs(centerX - tplCenterX) < threshold) {
          boxX = tplCenterX - boxW / 2;
          addGuideLine(tplCenterX, 0, tplCenterX, tpl.heightPt);
        }
        if (Math.abs(centerY - tplCenterY) < threshold) {
          boxY = tplCenterY - boxH / 2;
          addGuideLine(0, tplCenterY, tpl.widthPt, tplCenterY);
        }
      }

      if (doGuides) {
        for (const other of layersRef.current) {
          if (other.id === layer.id || !other.visible) continue;
          const otherCenterX = other.x + other.width / 2;
          const otherCenterY = other.y + other.height / 2;

          if (Math.abs(boxX - other.x) < threshold) {
            boxX = other.x;
            addGuideLine(other.x, 0, other.x, tpl.heightPt);
          } else if (Math.abs(centerX - otherCenterX) < threshold) {
            boxX = otherCenterX - boxW / 2;
            addGuideLine(otherCenterX, 0, otherCenterX, tpl.heightPt);
          } else if (Math.abs(boxX + boxW - (other.x + other.width)) < threshold) {
            boxX = other.x + other.width - boxW;
            addGuideLine(other.x + other.width, 0, other.x + other.width, tpl.heightPt);
          }

          if (Math.abs(boxY - other.y) < threshold) {
            boxY = other.y;
            addGuideLine(0, other.y, tpl.widthPt, other.y);
          } else if (Math.abs(centerY - otherCenterY) < threshold) {
            boxY = otherCenterY - boxH / 2;
            addGuideLine(0, otherCenterY, tpl.widthPt, otherCenterY);
          }
        }
      }

      target.set({
        left: boxX - meta.offsetY * sinT,
        top: boxY + meta.offsetY * cosT,
      });
    });

    canvas.on('object:modified', (opt) => {
      clearGuides();
      const target = opt.target;
      if (!target) return;
      const meta = metaMapRef.current.get(target);
      if (!meta) return;

      const rotation = Number(((target.angle ?? 0) % 360).toFixed(2));
      const theta = (rotation * Math.PI) / 180;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const newX = Number(((target.left ?? 0) + meta.offsetY * sinT).toFixed(2));
      const newY = Number(((target.top ?? 0) - meta.offsetY * cosT).toFixed(2));
      const scaleRatioX = (target.scaleX ?? 1) / (meta.baseScaleX || 1);
      const scaleRatioY = (target.scaleY ?? 1) / (meta.baseScaleY || 1);
      const newWidth = Math.max(
        20,
        Number(((target.width ?? 100) * scaleRatioX).toFixed(2)),
      );

      const layer = layersRef.current.find((l) => l.id === meta.layerId);
      const newHeight = layer
        ? Math.max(12, Number((layer.height * scaleRatioY).toFixed(2)))
        : 40;

      onCommitRef.current(meta.layerId, {
        x: newX,
        y: newY,
        width: newWidth,
        height: newHeight,
        rotation,
      });
    });

    canvas.on('mouse:up', () => {
      clearGuides();
      canvas.requestRenderAll();
    });

    canvas.on('text:editing:entered', (opt) => {
      const target = opt.target as StyledTextbox | undefined;
      if (!target) return;
      const meta = metaMapRef.current.get(target);
      if (!meta) return;
      editingLayerIdRef.current = meta.layerId;

      if (/^\{\{[^}]+\}\}$/.test((target.text ?? '').trim())) {
        target.selectAll();
        canvas.requestRenderAll();
      }

      const ta = target.hiddenTextarea;
      if (ta) {
        const handleBlur = () => {
          ta.removeEventListener('blur', handleBlur);
          if (target.isEditing) {
            target.exitEditing();
          }
        };
        ta.addEventListener('blur', handleBlur);
      }
    });

    canvas.on('text:changed', (opt) => {
      const target = opt.target as StyledTextbox | undefined;
      if (!target) return;
      const meta = metaMapRef.current.get(target);
      if (!meta) return;
      onCommitTextRef.current(meta.layerId, target.text ?? '');
    });

    canvas.on('text:editing:exited', (opt) => {
      const target = opt.target as StyledTextbox | undefined;
      const meta = target ? metaMapRef.current.get(target) : undefined;
      editingLayerIdRef.current = null;
      if (target && meta) {
        onCommitTextRef.current(meta.layerId, target.text ?? '');
      }
      setEditExitTick((t) => t + 1);
    });

    return () => {
      editingLayerIdRef.current = null;
      void canvas.dispose();
      fabricRef.current = null;
      bgImageRef.current = null;
      bgUrlRef.current = undefined;
      host.innerHTML = '';
    };
  }, []);

  // Load background image whenever previewDataUrl changes
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;

    if (!previewDataUrl) {
      bgImageRef.current = null;
      bgUrlRef.current = undefined;
      setBgLoadedTick((t) => t + 1);
      return;
    }

    if (bgUrlRef.current === previewDataUrl && bgImageRef.current) {
      return;
    }

    let cancelled = false;
    FabricImage.fromURL(previewDataUrl).then((img) => {
      if (cancelled || !fabricRef.current) return;
      const scaleX = template.widthPt / (img.width || template.widthPt);
      const scaleY = template.heightPt / (img.height || template.heightPt);
      img.set({
        left: 0,
        top: 0,
        originX: 'left',
        originY: 'top',
        scaleX,
        scaleY,
        selectable: false,
        evented: false,
        hasControls: false,
        hasBorders: false,
      });
      bgImageRef.current = img;
      bgUrlRef.current = previewDataUrl;
      setBgLoadedTick((t) => t + 1);
    });

    return () => {
      cancelled = true;
    };
  }, [previewDataUrl, template.widthPt, template.heightPt, canvasTick]);

  // Sync dimensions, zoom, background, and layers into Fabric canvas
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    if (editingLayerIdRef.current) return;

    syncingRef.current = true;
    const pixelW = Math.max(1, Math.round(template.widthPt * zoom));
    const pixelH = Math.max(1, Math.round(template.heightPt * zoom));
    canvas.setDimensions({ width: pixelW, height: pixelH });
    canvas.setZoom(zoom);

    canvas.clear();
    canvas.backgroundColor = '#ffffff';
    metaMapRef.current.clear();
    guideLinesRef.current = [];

    if (bgImageRef.current) {
      const scaleX =
        template.widthPt / (bgImageRef.current.width || template.widthPt);
      const scaleY =
        template.heightPt / (bgImageRef.current.height || template.heightPt);
      bgImageRef.current.set({ scaleX, scaleY, left: 0, top: 0 });
      canvas.add(bgImageRef.current);
    }

    let activeObjectToSelect: FabricObject | null = null;

    for (const layer of layers) {
      if (!layer.visible) continue;

      const resolvedText = resolveLayerText(layer, rowData, manualData);
      const fitted = computeFittedTextLayout(
        resolvedText || ' ',
        layer,
        createCanvasTextMeasurer(layer),
      );

      const lineHeightPx =
        fitted.fontSize * (layer.lineHeight || 1.2) * (layer.scaleY || 1);
      const totalTextH = fitted.lines.length * lineHeightPx;

      let offsetY = 0;
      if (layer.verticalAlign === 'middle') {
        offsetY = Math.max(0, (layer.height - totalTextH) / 2);
      } else if (layer.verticalAlign === 'bottom') {
        offsetY = Math.max(0, layer.height - totalTextH);
      }

      const theta = ((layer.rotation || 0) * Math.PI) / 180;
      const left = layer.x - offsetY * Math.sin(theta);
      const top = layer.y + offsetY * Math.cos(theta);

      if (!fullscreen && layer.id === selectedLayerId) {
        const boxOutline = new Rect({
          left: layer.x,
          top: layer.y,
          width: layer.width,
          height: layer.height,
          angle: layer.rotation || 0,
          originX: 'left',
          originY: 'top',
          fill: 'transparent',
          stroke: '#52525B',
          strokeWidth: 1 / Math.max(0.25, zoom),
          strokeDashArray: [4 / Math.max(0.25, zoom), 3 / Math.max(0.25, zoom)],
          selectable: false,
          evented: false,
          excludeFromExport: true,
        });
        canvas.add(boxOutline);
      }

      const tb = new StyledTextbox(fitted.lines.join('\n'), {
        left,
        top,
        width: Math.max(10, layer.width / (layer.scaleX || 1)),
        originX: 'left',
        originY: 'top',
        fontFamily: `"${layer.fontFamily}", sans-serif`,
        fontSize: fitted.fontSize,
        fontWeight: layer.bold ? Math.max(700, layer.fontWeight) : layer.fontWeight,
        fontStyle: layer.italic ? 'italic' : 'normal',
        underline: layer.underline,
        fill: layer.color,
        opacity: layer.opacity,
        charSpacing: ((layer.letterSpacing || 0) / Math.max(1, fitted.fontSize)) * 1000,
        lineHeight: layer.lineHeight || 1.2,
        textAlign: layer.textAlign,
        angle: layer.rotation || 0,
        scaleX: layer.scaleX || 1,
        scaleY: layer.scaleY || 1,
        selectable: !fullscreen && !layer.locked,
        evented: !fullscreen && !layer.locked,
        hasControls: !fullscreen && !layer.locked,
        hasBorders: !fullscreen,
        lockScalingFlip: true,
        borderColor: '#111111',
        cornerColor: '#ffffff',
        cornerStrokeColor: '#111111',
        cornerSize: 7,
        transparentCorners: false,
      });
      tb.customWordSpacing = layer.wordSpacing || 0;
      (tb as unknown as { editable: boolean }).editable =
        !fullscreen && !layer.locked;

      metaMapRef.current.set(tb, {
        layerId: layer.id,
        offsetY,
        rotation: layer.rotation || 0,
        baseScaleX: layer.scaleX || 1,
        baseScaleY: layer.scaleY || 1,
      });

      canvas.add(tb);

      if (!fullscreen && layer.id === selectedLayerId && !layer.locked) {
        activeObjectToSelect = tb;
      }
    }

    if (activeObjectToSelect) {
      canvas.setActiveObject(activeObjectToSelect);
    }

    canvas.renderAll();
    syncingRef.current = false;
  }, [
    template.widthPt,
    template.heightPt,
    zoom,
    layers,
    rowData,
    manualData,
    selectedLayerId,
    fullscreen,
    bgLoadedTick,
    canvasTick,
    editExitTick,
  ]);

  const rulerTicksX = useMemo(() => {
    const step = zoom < 0.5 ? 100 : 50;
    const ticks: number[] = [];
    for (let v = 0; v <= template.widthPt; v += step) {
      ticks.push(v);
    }
    return ticks;
  }, [template.widthPt, zoom]);

  const rulerTicksY = useMemo(() => {
    const step = zoom < 0.5 ? 100 : 50;
    const ticks: number[] = [];
    for (let v = 0; v <= template.heightPt; v += step) {
      ticks.push(v);
    }
    return ticks;
  }, [template.heightPt, zoom]);

  const canvasW = Math.round(template.widthPt * zoom);
  const canvasH = Math.round(template.heightPt * zoom);
  const gridPx = Math.max(4, gridSize * zoom);

  return (
    <div
      ref={containerRef}
      className={
        fullscreen
          ? 'fixed inset-0 z-50 bg-neutral-950/95 flex flex-col items-center justify-center p-3 sm:p-6'
          : `${className ?? 'flex-1 flex'} min-w-0 min-h-0 bg-neutral-100/90 dark:bg-neutral-900 overflow-auto relative items-center justify-center p-3 sm:p-6 lg:p-8`
      }
    >
      {fullscreen && (
        <div className="absolute top-3 inset-x-3 sm:top-4 sm:inset-x-6 flex flex-wrap items-center justify-between gap-2 text-white z-10">
          <div className="text-xs font-medium truncate max-w-full">
            Preview — {recipientCounterText}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onPrevRecipient}
              className="px-3 py-1 text-xs rounded border border-neutral-600 hover:bg-neutral-800"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={onNextRecipient}
              className="px-3 py-1 text-xs rounded border border-neutral-600 hover:bg-neutral-800"
            >
              Next
            </button>
            <button
              type="button"
              onClick={onExitFullscreen}
              className="px-3 py-1 text-xs font-medium rounded bg-white text-neutral-950 hover:bg-neutral-200"
            >
              Exit Preview
            </button>
          </div>
        </div>
      )}

      <div className="relative inline-flex flex-col">
        {!fullscreen && showRulers && (
          <div className="flex">
            <div className="w-6 h-6 shrink-0 bg-neutral-200 dark:bg-neutral-800 border-r border-b border-neutral-300 dark:border-neutral-700 text-[9px] font-mono text-neutral-500 flex items-center justify-center">
              pt
            </div>
            <div
              className="h-6 relative bg-neutral-50 dark:bg-neutral-950 border-b border-neutral-300 dark:border-neutral-700 overflow-hidden select-none"
              style={{ width: canvasW }}
            >
              {rulerTicksX.map((pt) => (
                <div
                  key={pt}
                  className="absolute top-0 bottom-0 border-l border-neutral-300 dark:border-neutral-700 text-[9px] font-mono text-neutral-500 pl-0.5"
                  style={{ left: pt * zoom }}
                >
                  {pt}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex">
          {!fullscreen && showRulers && (
            <div
              className="w-6 relative bg-neutral-50 dark:bg-neutral-950 border-r border-neutral-300 dark:border-neutral-700 overflow-hidden select-none shrink-0"
              style={{ height: canvasH }}
            >
              {rulerTicksY.map((pt) => (
                <div
                  key={pt}
                  className="absolute left-0 right-0 border-t border-neutral-300 dark:border-neutral-700 text-[9px] font-mono text-neutral-500 px-0.5 leading-none pt-0.5"
                  style={{ top: pt * zoom }}
                >
                  {pt}
                </div>
              ))}
            </div>
          )}

          <div
            className="relative shadow-[0_12px_32px_rgba(0,0,0,0.08)] border border-neutral-300/90 dark:border-neutral-700 bg-white"
            style={{ width: canvasW, height: canvasH }}
          >
            <div ref={canvasHostRef} className="w-full h-full" />
            {!fullscreen && showGrid && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage: `linear-gradient(to right, rgba(0,0,0,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.08) 1px, transparent 1px)`,
                  backgroundSize: `${gridPx}px ${gridPx}px`,
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

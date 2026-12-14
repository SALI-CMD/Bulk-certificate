import { PDFDocument } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type {
  CertificateTemplate,
  CsvRow,
  ExportQuality,
  ExportSettings,
  FontEntry,
  GenerationProgress,
  RecipientOverridesMap,
  TextLayer,
} from '../types';
import { fontRegistry } from './fontManager';
import {
  type FontBytesLookup,
  type PreparedBackgroundInput,
  embedPreparedBackground,
  renderCertificatePageCore,
  runBulkExportCore,
  savePdfWithFontFix,
} from './pdfRendererCore';
import type {
  WorkerResponseMessage,
  WorkerStartMessage,
} from '../workers/bulkExport.worker';

export const QUALITY_DPI_MAP: Record<ExportQuality, number> = {
  high: 300,
  medium: 150,
  small: 96,
};

export async function prepareBackgroundInput(
  template: CertificateTemplate,
  rawBytes: Uint8Array,
  quality: ExportQuality,
): Promise<PreparedBackgroundInput> {
  if (template.mimeType === 'application/pdf') {
    return { kind: 'pdf', bytes: rawBytes };
  }

  if (quality === 'high') {
    return {
      kind: template.mimeType === 'image/png' ? 'png' : 'jpg',
      bytes: rawBytes,
    };
  }

  const targetDpi = QUALITY_DPI_MAP[quality];
  const blob = new Blob([new Uint8Array(rawBytes)], { type: template.mimeType });
  const bitmap = await createImageBitmap(blob);

  const desiredW = Math.max(1, Math.round((template.widthPt / 72) * targetDpi));
  const desiredH = Math.max(1, Math.round((template.heightPt / 72) * targetDpi));
  const outW = Math.min(bitmap.width, desiredW);
  const outH = Math.min(bitmap.height, desiredH);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(bitmap, 0, 0, outW, outH);
  bitmap.close();

  const jpegQuality = quality === 'medium' ? 0.82 : 0.62;
  const outBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to compress raster template'))),
      'image/jpeg',
      jpegQuality,
    );
  });

  return {
    kind: 'jpg',
    bytes: new Uint8Array(await outBlob.arrayBuffer()),
  };
}

export async function estimateCertificateSizeBytes(
  template: CertificateTemplate,
  templateBytes: Uint8Array,
  quality: ExportQuality,
): Promise<number> {
  if (template.mimeType === 'application/pdf') {
    return templateBytes.byteLength + 4500;
  }
  const prepared = await prepareBackgroundInput(template, templateBytes, quality);
  return prepared.bytes.byteLength + 4500;
}

const createMainThreadFontLookup = (): FontBytesLookup => {
  return async (layer, availableFonts) => {
    const resolved = await fontRegistry.resolveFontBytes(
      layer.fontFamily,
      layer.fontId,
      layer.bold,
      layer.italic,
      availableFonts,
    );
    return {
      bytes: resolved.bytes,
      warning: resolved.warning,
      noSubsetting: Boolean(
        resolved.warning && resolved.warning.includes('disallows subsetting'),
      ),
    };
  };
};

async function collectFontBytesForWorker(
  template: CertificateTemplate,
  rows: CsvRow[],
  overrides: RecipientOverridesMap,
  availableFonts: FontEntry[],
  targetIndices: number[],
): Promise<
  Record<string, { bytes: Uint8Array; warning?: string; noSubsetting?: boolean }>
> {
  const map: Record<
    string,
    { bytes: Uint8Array; warning?: string; noSubsetting?: boolean }
  > = {};
  const seenKeys = new Set<string>();

  const collectLayer = async (layer: TextLayer) => {
    const key = `${layer.fontId ?? 'none'}::${layer.fontFamily}::${layer.bold ? 1 : 0}::${layer.italic ? 1 : 0}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    const resolved = await fontRegistry.resolveFontBytes(
      layer.fontFamily,
      layer.fontId,
      layer.bold,
      layer.italic,
      availableFonts,
    );
    if (resolved.bytes) {
      map[key] = {
        bytes: resolved.bytes,
        warning: resolved.warning,
        noSubsetting: Boolean(
          resolved.warning && resolved.warning.includes('disallows subsetting'),
        ),
      };
    }
  };

  for (const baseLayer of template.layers) {
    await collectLayer(baseLayer);
  }

  const templateOverrides = overrides[template.id];
  if (templateOverrides) {
    for (const idx of targetIndices) {
      const row = rows[idx];
      const rowOvr = row ? templateOverrides[row.id] : undefined;
      if (!rowOvr) continue;
      for (const baseLayer of template.layers) {
        const layerOvr = rowOvr[baseLayer.id];
        if (layerOvr) {
          await collectLayer({ ...baseLayer, ...layerOvr });
        }
      }
    }
  }

  return map;
}

export async function generateSingleCertificatePdf(
  template: CertificateTemplate,
  templateBytes: Uint8Array,
  row: CsvRow | undefined,
  overrides: RecipientOverridesMap,
  availableFonts: FontEntry[],
  quality: ExportQuality,
  manualData?: Record<string, string>,
): Promise<{ bytes: Uint8Array; warnings: string[] }> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);
  const page = pdfDoc.addPage([template.widthPt, template.heightPt]);
  const preparedBg = await prepareBackgroundInput(template, templateBytes, quality);
  const bgRes = await embedPreparedBackground(pdfDoc, preparedBg);
  const fontCache = new Map();
  const rowOverrides = row ? overrides[template.id]?.[row.id] : undefined;

  const warnings = await renderCertificatePageCore(
    pdfDoc,
    page,
    template,
    bgRes,
    row?.data,
    rowOverrides,
    fontCache,
    availableFonts,
    createMainThreadFontLookup(),
    manualData,
  );

  return { bytes: await savePdfWithFontFix(pdfDoc), warnings };
}

export interface BulkExportOptions {
  mode: 'selected' | 'all-zip' | 'all-combined';
  template: CertificateTemplate;
  templateBytes: Uint8Array;
  rows: CsvRow[];
  overrides: RecipientOverridesMap;
  availableFonts: FontEntry[];
  exportSettings: ExportSettings;
  onlyIndices?: number[];
  onProgress: (progress: GenerationProgress) => void;
  signal: AbortSignal;
}

export async function runBulkCertificateExport(
  opts: BulkExportOptions,
): Promise<GenerationProgress> {
  const {
    mode,
    template,
    templateBytes,
    rows,
    overrides,
    availableFonts,
    exportSettings,
    onlyIndices,
    onProgress,
    signal,
  } = opts;

  const targetIndices = onlyIndices ?? rows.map((_, i) => i);
  const background = await prepareBackgroundInput(
    template,
    templateBytes,
    exportSettings.quality,
  );

  if (typeof Worker !== 'undefined') {
    const fontBytesByKey = await collectFontBytesForWorker(
      template,
      rows,
      overrides,
      availableFonts,
      targetIndices,
    );

    return new Promise<GenerationProgress>((resolve) => {
      const worker = new Worker(
        new URL('../workers/bulkExport.worker.ts', import.meta.url),
        { type: 'module' },
      );

      const onAbort = () => {
        worker.postMessage({ type: 'cancel' });
      };
      signal.addEventListener('abort', onAbort, { once: true });

      worker.onmessage = (event: MessageEvent<WorkerResponseMessage>) => {
        const msg = event.data;
        if (msg.type === 'progress') {
          onProgress(msg.progress);
        } else if (msg.type === 'done') {
          signal.removeEventListener('abort', onAbort);
          worker.terminate();
          const finalProgress: GenerationProgress = {
            ...msg.progress,
            downloadBlob: msg.outputBuffer
              ? new Blob([msg.outputBuffer], {
                  type: msg.outputMimeType || 'application/octet-stream',
                })
              : undefined,
            downloadFilename: msg.outputFilename,
          };
          onProgress(finalProgress);
          resolve(finalProgress);
        } else if (msg.type === 'error') {
          signal.removeEventListener('abort', onAbort);
          worker.terminate();
          const errProgress: GenerationProgress = {
            status: 'error',
            mode,
            total: targetIndices.length,
            completed: 0,
            failed: targetIndices.length,
            failedIndices: targetIndices,
            failedErrors: { 0: msg.message },
            currentLabel: msg.message,
          };
          onProgress(errProgress);
          resolve(errProgress);
        }
      };

      worker.onerror = (err) => {
        signal.removeEventListener('abort', onAbort);
        worker.terminate();
        const errProgress: GenerationProgress = {
          status: 'error',
          mode,
          total: targetIndices.length,
          completed: 0,
          failed: targetIndices.length,
          failedIndices: targetIndices,
          failedErrors: { 0: err.message || 'Worker crashed' },
          currentLabel: err.message || 'Worker error',
        };
        onProgress(errProgress);
        resolve(errProgress);
      };

      const startPayload: WorkerStartMessage = {
        type: 'start',
        mode,
        template,
        background,
        rows,
        overrides,
        availableFonts,
        exportSettings,
        onlyIndices: targetIndices,
        fontBytesByKey,
      };
      worker.postMessage(startPayload);
    });
  }

  const coreResult = await runBulkExportCore({
    mode,
    template,
    background,
    rows,
    overrides,
    availableFonts,
    exportSettings,
    onlyIndices: targetIndices,
    lookupFontBytes: createMainThreadFontLookup(),
    onProgress,
    isAborted: () => signal.aborted,
  });

  const finalProgress: GenerationProgress = {
    ...coreResult.progress,
    downloadBlob: coreResult.outputBytes
      ? new Blob([new Uint8Array(coreResult.outputBytes)], {
          type: coreResult.outputMimeType || 'application/octet-stream',
        })
      : undefined,
    downloadFilename: coreResult.outputFilename,
  };
  onProgress(finalProgress);
  return finalProgress;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

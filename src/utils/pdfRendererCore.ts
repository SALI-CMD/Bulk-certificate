import {
  PDFDict,
  PDFDocument,
  PDFFont,
  PDFImage,
  PDFName,
  PDFNumber,
  PDFPage,
  degrees,
  rgb,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import JSZip from 'jszip';
import type {
  CertificateTemplate,
  CsvRow,
  ExportSettings,
  FontEntry,
  GenerationProgress,
  RecipientOverridesMap,
  TextLayer,
} from '../types';
import {
  getStandardPdfFallback,
  inspectFontEmbedding,
} from './fontManager';
import { buildCertificateFilename } from './filenameUtils';
import {
  hexToRgb,
  mergeLayerWithOverride,
  resolveLayerText,
} from './textUtils';
import { computeFittedTextLayout } from './textLayout';

export interface FontBytesResolution {
  bytes?: Uint8Array;
  warning?: string;
  noSubsetting?: boolean;
}

export type FontBytesLookup = (
  layer: TextLayer,
  availableFonts: FontEntry[],
) => Promise<FontBytesResolution>;

export type PreparedBackgroundInput =
  | { kind: 'pdf'; bytes: Uint8Array }
  | { kind: 'png'; bytes: Uint8Array }
  | { kind: 'jpg'; bytes: Uint8Array };

interface FontCacheEntry {
  pdfFont: PDFFont;
  warning?: string;
}

export function ensureFontFile2Length1(pdfDoc: PDFDocument): void {
  for (const [, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict)) continue;
    const type = obj.get(PDFName.of('Type'));
    if (type?.toString() !== '/FontDescriptor') continue;
    const ff2Ref = obj.get(PDFName.of('FontFile2'));
    if (!ff2Ref) continue;
    const ff2 = pdfDoc.context.lookup(ff2Ref) as
      | { dict?: PDFDict; getUnencodedContents?: () => Uint8Array }
      | undefined;
    if (ff2?.dict && typeof ff2.getUnencodedContents === 'function') {
      if (!ff2.dict.has(PDFName.of('Length1'))) {
        const rawLen = ff2.getUnencodedContents().length;
        ff2.dict.set(PDFName.of('Length1'), PDFNumber.of(rawLen));
      }
    }
  }
}

async function getOrEmbedFont(
  pdfDoc: PDFDocument,
  cache: Map<string, FontCacheEntry>,
  layer: TextLayer,
  availableFonts: FontEntry[],
  lookupFontBytes: FontBytesLookup,
): Promise<FontCacheEntry> {
  const key = `${layer.fontId ?? 'none'}::${layer.fontFamily}::${layer.bold ? 1 : 0}::${layer.italic ? 1 : 0}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const resolved = await lookupFontBytes(layer, availableFonts);

  if (resolved.bytes) {
    try {
      const inspection = inspectFontEmbedding(resolved.bytes);
      // @pdf-lib/fontkit's TTF subsetter corrupts modern/variable TTF fonts (e.g. Inter24pt-Bold)
      // causing Adobe Acrobat "Cannot extract the embedded font". Embed full TTF when !isCFF.
      const shouldSubset = inspection.isCFF ? !resolved.noSubsetting : false;
      const pdfFont = await pdfDoc.embedFont(resolved.bytes, {
        subset: shouldSubset,
        customName: !shouldSubset ? inspection.postscriptName : undefined,
      });
      const entry: FontCacheEntry = { pdfFont, warning: resolved.warning };
      cache.set(key, entry);
      return entry;
    } catch {
      // Fall back to standard PDF font
    }
  }

  const fallbackStd = getStandardPdfFallback(
    layer.fontFamily,
    layer.bold,
    layer.italic,
  );
  const pdfFont = await pdfDoc.embedFont(fallbackStd);
  const entry: FontCacheEntry = { pdfFont, warning: resolved.warning };
  cache.set(key, entry);
  return entry;
}

export function measureLineWidthPdf(
  text: string,
  font: PDFFont,
  fontSize: number,
  letterSpacing: number,
  wordSpacing: number,
  scaleX: number,
): number {
  if (!text) return 0;
  let baseWidth = 0;
  try {
    baseWidth = font.widthOfTextAtSize(text, fontSize);
  } catch {
    baseWidth = text.length * fontSize * 0.55;
  }
  const chars = Array.from(text).length;
  const extraLetter = Math.max(0, chars - 1) * (letterSpacing || 0);
  const spaces = (text.match(/ /g) || []).length;
  const extraWord = spaces * (wordSpacing || 0);
  return (baseWidth + extraLetter + extraWord) * (scaleX || 1);
}

function drawLineWithSpacing(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  font: PDFFont,
  fontSize: number,
  color: ReturnType<typeof rgb>,
  opacity: number,
  rotationDeg: number,
  letterSpacing: number,
  wordSpacing: number,
  scaleX: number,
  scaleY: number,
  underline: boolean,
): void {
  const effectiveSize = fontSize * Math.max(0.1, scaleY || 1);
  const theta = (rotationDeg * Math.PI) / 180;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const drawSegment = (seg: string, localOffsetX: number) => {
    if (!seg) return;
    const gx = x + localOffsetX * cosT;
    const gy = y - localOffsetX * sinT;
    try {
      page.drawText(seg, {
        x: gx,
        y: gy,
        size: effectiveSize,
        font,
        color,
        opacity,
        rotate: degrees(-rotationDeg),
      });
    } catch {
      const safeSeg = seg.replace(/[^\x20-\xFF]/g, '?');
      page.drawText(safeSeg, {
        x: gx,
        y: gy,
        size: effectiveSize,
        font,
        color,
        opacity,
        rotate: degrees(-rotationDeg),
      });
    }
  };

  if (!letterSpacing && !wordSpacing) {
    drawSegment(text, 0);
  } else if (!letterSpacing && wordSpacing) {
    const words = text.split(/( )/);
    let cursorX = 0;
    for (const part of words) {
      if (part === ' ') {
        let sw = 0;
        try {
          sw = font.widthOfTextAtSize(' ', effectiveSize);
        } catch {
          sw = effectiveSize * 0.25;
        }
        cursorX += (sw + wordSpacing) * (scaleX || 1);
      } else if (part.length > 0) {
        drawSegment(part, cursorX);
        let pw = 0;
        try {
          pw = font.widthOfTextAtSize(part, effectiveSize);
        } catch {
          pw = part.length * effectiveSize * 0.55;
        }
        cursorX += pw * (scaleX || 1);
      }
    }
  } else {
    const chars = Array.from(text);
    let cursorX = 0;
    for (const ch of chars) {
      if (ch === ' ') {
        let sw = 0;
        try {
          sw = font.widthOfTextAtSize(' ', effectiveSize);
        } catch {
          sw = effectiveSize * 0.25;
        }
        cursorX += (sw + letterSpacing + wordSpacing) * (scaleX || 1);
      } else {
        drawSegment(ch, cursorX);
        let cw = 0;
        try {
          cw = font.widthOfTextAtSize(ch, effectiveSize);
        } catch {
          cw = effectiveSize * 0.55;
        }
        cursorX += (cw + letterSpacing) * (scaleX || 1);
      }
    }
  }

  if (underline && text.trim().length > 0) {
    const lineW = measureLineWidthPdf(
      text,
      font,
      fontSize,
      letterSpacing,
      wordSpacing,
      scaleX,
    );
    const dyUnderline = effectiveSize * 0.14;
    const ux1 = x + dyUnderline * sinT;
    const uy1 = y - dyUnderline * cosT;
    const ux2 = ux1 + lineW * cosT;
    const uy2 = uy1 - lineW * sinT;
    page.drawLine({
      start: { x: ux1, y: uy1 },
      end: { x: ux2, y: uy2 },
      thickness: Math.max(0.6, effectiveSize * 0.06),
      color,
      opacity,
    });
  }
}

export async function embedPreparedBackground(
  pdfDoc: PDFDocument,
  bg: PreparedBackgroundInput,
) {
  if (bg.kind === 'pdf') {
    const [embeddedPage] = await pdfDoc.embedPdf(bg.bytes, [0]);
    return { kind: 'pdf' as const, embeddedPage };
  }
  const embeddedImage =
    bg.kind === 'png'
      ? await pdfDoc.embedPng(bg.bytes)
      : await pdfDoc.embedJpg(bg.bytes);
  return { kind: 'image' as const, embeddedImage };
}

export async function renderCertificatePageCore(
  pdfDoc: PDFDocument,
  page: PDFPage,
  template: CertificateTemplate,
  backgroundResource:
    | { kind: 'pdf'; embeddedPage: Awaited<ReturnType<PDFDocument['embedPdf']>>[0] }
    | { kind: 'image'; embeddedImage: PDFImage },
  rowData: Record<string, string>,
  rowOverrides: Record<string, Partial<TextLayer>> | undefined,
  fontCache: Map<string, FontCacheEntry>,
  availableFonts: FontEntry[],
  lookupFontBytes: FontBytesLookup,
): Promise<string[]> {
  const warnings: string[] = [];

  if (backgroundResource.kind === 'pdf') {
    page.drawPage(backgroundResource.embeddedPage, {
      x: 0,
      y: 0,
      width: template.widthPt,
      height: template.heightPt,
    });
  } else {
    page.drawImage(backgroundResource.embeddedImage, {
      x: 0,
      y: 0,
      width: template.widthPt,
      height: template.heightPt,
    });
  }

  for (const baseLayer of template.layers) {
    const layer = mergeLayerWithOverride(baseLayer, rowOverrides?.[baseLayer.id]);
    if (!layer.visible) continue;

    const resolvedText = resolveLayerText(layer, rowData);
    if (!resolvedText) continue;

    const { pdfFont, warning } = await getOrEmbedFont(
      pdfDoc,
      fontCache,
      layer,
      availableFonts,
      lookupFontBytes,
    );
    if (warning && !warnings.includes(warning)) {
      warnings.push(warning);
    }

    const fitted = computeFittedTextLayout(resolvedText, layer, {
      measureTextWidth: (t, sz) =>
        measureLineWidthPdf(
          t,
          pdfFont,
          sz,
          layer.letterSpacing,
          layer.wordSpacing,
          layer.scaleX,
        ),
    });

    const fontSize = fitted.fontSize;
    const lineHeightPx =
      fontSize * (layer.lineHeight || 1.2) * (layer.scaleY || 1);
    const totalTextHeight = fitted.lines.length * lineHeightPx;

    let startOffsetY = 0;
    if (layer.verticalAlign === 'middle') {
      startOffsetY = Math.max(0, (layer.height - totalTextHeight) / 2);
    } else if (layer.verticalAlign === 'bottom') {
      startOffsetY = Math.max(0, layer.height - totalTextHeight);
    }

    const { r, g, b } = hexToRgb(layer.color);
    const pdfColor = rgb(r / 255, g / 255, b / 255);
    const opacity = Math.max(0, Math.min(1, layer.opacity ?? 1));
    const theta = ((layer.rotation || 0) * Math.PI) / 180;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    fitted.lines.forEach((line, lineIdx) => {
      if (!line) return;
      const lineW = measureLineWidthPdf(
        line,
        pdfFont,
        fontSize,
        layer.letterSpacing,
        layer.wordSpacing,
        layer.scaleX,
      );

      let localX = 0;
      if (layer.textAlign === 'center') {
        localX = (layer.width - lineW) / 2;
      } else if (layer.textAlign === 'right') {
        localX = layer.width - lineW;
      }

      const ascentOffset = fontSize * 0.82 * (layer.scaleY || 1);
      const localY = startOffsetY + lineIdx * lineHeightPx + ascentOffset;

      const screenX = layer.x + localX * cosT - localY * sinT;
      const screenY = layer.y + localX * sinT + localY * cosT;
      const pdfX = screenX;
      const pdfY = template.heightPt - screenY;

      drawLineWithSpacing(
        page,
        line,
        pdfX,
        pdfY,
        pdfFont,
        fontSize,
        pdfColor,
        opacity,
        layer.rotation || 0,
        layer.letterSpacing || 0,
        layer.wordSpacing || 0,
        layer.scaleX || 1,
        layer.scaleY || 1,
        layer.underline,
      );
    });
  }

  return warnings;
}

export interface CoreBulkExportParams {
  mode: 'selected' | 'all-zip' | 'all-combined';
  template: CertificateTemplate;
  background: PreparedBackgroundInput;
  rows: CsvRow[];
  overrides: RecipientOverridesMap;
  availableFonts: FontEntry[];
  exportSettings: ExportSettings;
  onlyIndices?: number[];
  lookupFontBytes: FontBytesLookup;
  onProgress: (progress: GenerationProgress) => void;
  isAborted: () => boolean;
}

export async function runBulkExportCore(params: CoreBulkExportParams): Promise<{
  progress: GenerationProgress;
  outputBytes?: Uint8Array;
  outputMimeType?: string;
  outputFilename?: string;
}> {
  const {
    mode,
    template,
    background,
    rows,
    overrides,
    availableFonts,
    exportSettings,
    onlyIndices,
    lookupFontBytes,
    onProgress,
    isAborted,
  } = params;

  const targetIndices = onlyIndices ?? rows.map((_, i) => i);
  const progress: GenerationProgress = {
    status: 'running',
    mode,
    total: targetIndices.length,
    completed: 0,
    failed: 0,
    failedIndices: [],
    failedErrors: {},
    currentLabel: 'Preparing export...',
  };
  onProgress({ ...progress });

  if (mode === 'all-combined') {
    const combinedDoc = await PDFDocument.create();
    combinedDoc.registerFontkit(fontkit);
    const bgRes = await embedPreparedBackground(combinedDoc, background);
    const fontCache = new Map<string, FontCacheEntry>();

    for (let k = 0; k < targetIndices.length; k++) {
      if (isAborted()) {
        progress.status = 'cancelled';
        progress.currentLabel = 'Generation cancelled';
        onProgress({ ...progress });
        return { progress };
      }

      const rowIdx = targetIndices[k];
      const row = rows[rowIdx];
      progress.currentLabel =
        row.data['Name'] || Object.values(row.data)[0] || `Row ${rowIdx + 1}`;

      try {
        const page = combinedDoc.addPage([template.widthPt, template.heightPt]);
        const rowOverrides = overrides[template.id]?.[row.id];
        await renderCertificatePageCore(
          combinedDoc,
          page,
          template,
          bgRes,
          row.data,
          rowOverrides,
          fontCache,
          availableFonts,
          lookupFontBytes,
        );
        progress.completed += 1;
      } catch (err) {
        progress.failed += 1;
        progress.failedIndices.push(rowIdx);
        progress.failedErrors[rowIdx] =
          err instanceof Error ? err.message : 'PDF page error';
      }

      onProgress({ ...progress });
    }

    ensureFontFile2Length1(combinedDoc);
    const pdfBytes = await combinedDoc.save();
    progress.status = 'completed';
    progress.currentLabel = 'Completed';
    progress.downloadFilename = 'All_Certificates.pdf';
    onProgress({ ...progress });
    return {
      progress,
      outputBytes: pdfBytes,
      outputMimeType: 'application/pdf',
      outputFilename: 'All_Certificates.pdf',
    };
  }

  const zip = new JSZip();
  const usedNames = new Set<string>();
  let singleBytes: Uint8Array | undefined;
  let singleName = 'Certificate.pdf';

  for (let k = 0; k < targetIndices.length; k++) {
    if (isAborted()) {
      progress.status = 'cancelled';
      progress.currentLabel = 'Generation cancelled';
      onProgress({ ...progress });
      return { progress };
    }

    const rowIdx = targetIndices[k];
    const row = rows[rowIdx];
    const filename = buildCertificateFilename(
      row.data,
      rowIdx,
      exportSettings,
      usedNames,
    );
    progress.currentLabel = filename;

    try {
      const doc = await PDFDocument.create();
      doc.registerFontkit(fontkit);
      const page = doc.addPage([template.widthPt, template.heightPt]);
      const bgRes = await embedPreparedBackground(doc, background);
      const fontCache = new Map<string, FontCacheEntry>();
      const rowOverrides = overrides[template.id]?.[row.id];

      await renderCertificatePageCore(
        doc,
        page,
        template,
        bgRes,
        row.data,
        rowOverrides,
        fontCache,
        availableFonts,
        lookupFontBytes,
      );

      ensureFontFile2Length1(doc);
      const bytes = await doc.save();
      zip.file(filename, bytes);
      if (targetIndices.length === 1) {
        singleBytes = bytes;
        singleName = filename;
      }
      progress.completed += 1;
    } catch (err) {
      progress.failed += 1;
      progress.failedIndices.push(rowIdx);
      progress.failedErrors[rowIdx] =
        err instanceof Error ? err.message : 'PDF generation error';
    }

    onProgress({ ...progress });
  }

  if (mode === 'selected' && targetIndices.length === 1 && singleBytes) {
    progress.status = 'completed';
    progress.currentLabel = 'Completed';
    progress.downloadFilename = singleName;
    onProgress({ ...progress });
    return {
      progress,
      outputBytes: singleBytes,
      outputMimeType: 'application/pdf',
      outputFilename: singleName,
    };
  }

  progress.currentLabel = 'Compressing ZIP archive...';
  onProgress({ ...progress });
  const zipBytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const outName =
    mode === 'selected' ? 'Selected_Certificates.zip' : 'Bulk_Certificates.zip';
  progress.status = 'completed';
  progress.currentLabel = 'Completed';
  progress.downloadFilename = outName;
  onProgress({ ...progress });

  return {
    progress,
    outputBytes: zipBytes,
    outputMimeType: 'application/zip',
    outputFilename: outName,
  };
}

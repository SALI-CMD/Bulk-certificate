import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {
  CertificateTemplate,
  Orientation,
  TemplateAsset,
  TemplateMimeType,
  TextLayer,
} from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function createDefaultLayer(
  overrides: Partial<TextLayer> & { id?: string; name: string },
): TextLayer {
  return {
    id:
      overrides.id ||
      `layer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    mode: 'static',
    text: 'Text',
    csvColumn: null,
    fontFamily: 'Georgia',
    fontId: null,
    fontSize: 20,
    fontWeight: 400,
    bold: false,
    italic: false,
    underline: false,
    color: '#111111',
    opacity: 1,
    letterSpacing: 0,
    wordSpacing: 0,
    lineHeight: 1.25,
    textAlign: 'center',
    verticalAlign: 'middle',
    x: 80,
    y: 200,
    width: 400,
    height: 60,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    textTransform: 'none',
    autoFit: false,
    minFontSize: 8,
    locked: false,
    visible: true,
    ...overrides,
  };
}

function buildTemplate01Layers(w: number, h: number): TextLayer[] {
  const padX = 76;
  const contentW = w - padX * 2;
  return [
    createDefaultLayer({
      id: 't1_kicker',
      name: 'Header Label',
      mode: 'static',
      text: 'CERTIFICATE OF ACHIEVEMENT',
      fontFamily: 'Arial',
      fontSize: 13,
      fontWeight: 600,
      bold: true,
      letterSpacing: 3,
      color: '#52525B',
      x: padX,
      y: 86,
      width: contentW,
      height: 26,
      textAlign: 'center',
      verticalAlign: 'middle',
    }),
    createDefaultLayer({
      id: 't1_subtitle',
      name: 'Presentation Line',
      mode: 'static',
      text: 'This certificate is proudly presented to',
      fontFamily: 'Georgia',
      fontSize: 15,
      italic: true,
      color: '#3F3F46',
      x: padX,
      y: 162,
      width: contentW,
      height: 28,
      textAlign: 'center',
      verticalAlign: 'middle',
    }),
    createDefaultLayer({
      id: 't1_name',
      name: 'Recipient Name',
      mode: 'dynamic',
      text: '{{Name}}',
      csvColumn: 'Name',
      fontFamily: 'Georgia',
      fontSize: 42,
      fontWeight: 700,
      bold: true,
      color: '#09090B',
      x: padX,
      y: 212,
      width: contentW,
      height: 68,
      textAlign: 'center',
      verticalAlign: 'middle',
      autoFit: true,
      minFontSize: 14,
    }),
    createDefaultLayer({
      id: 't1_desc',
      name: 'Course Lead-in',
      mode: 'static',
      text: 'for successfully completing the program',
      fontFamily: 'Arial',
      fontSize: 13,
      color: '#52525B',
      x: padX,
      y: 302,
      width: contentW,
      height: 24,
      textAlign: 'center',
      verticalAlign: 'middle',
    }),
    createDefaultLayer({
      id: 't1_course',
      name: 'Course Title',
      mode: 'dynamic',
      text: '{{Course}}',
      csvColumn: 'Course',
      fontFamily: 'Arial',
      fontSize: 22,
      fontWeight: 600,
      bold: true,
      color: '#18181B',
      x: padX,
      y: 334,
      width: contentW,
      height: 44,
      textAlign: 'center',
      verticalAlign: 'middle',
      autoFit: true,
      minFontSize: 11,
    }),
    createDefaultLayer({
      id: 't1_date',
      name: 'Issue Date',
      mode: 'dynamic',
      text: '{{Date}}',
      csvColumn: 'Date',
      fontFamily: 'Arial',
      fontSize: 12,
      color: '#18181B',
      x: 110,
      y: h - 122,
      width: 190,
      height: 24,
      textAlign: 'center',
      verticalAlign: 'middle',
      autoFit: true,
    }),
    createDefaultLayer({
      id: 't1_cert_id',
      name: 'Certificate ID',
      mode: 'dynamic',
      text: '{{Certificate ID}}',
      csvColumn: 'Certificate ID',
      fontFamily: 'Arial',
      fontSize: 11,
      letterSpacing: 0.8,
      color: '#52525B',
      x: w - 300,
      y: h - 122,
      width: 190,
      height: 24,
      textAlign: 'center',
      verticalAlign: 'middle',
      autoFit: true,
    }),
  ];
}

function buildTemplate02Layers(w: number, h: number): TextLayer[] {
  const leftX = 112;
  const contentW = w - leftX - 64;
  return [
    createDefaultLayer({
      id: 't2_kicker',
      name: 'Header Label',
      mode: 'static',
      text: 'CERTIFICATE OF COMPLETION',
      fontFamily: 'Helvetica',
      fontSize: 12,
      fontWeight: 700,
      bold: true,
      letterSpacing: 3.5,
      color: '#52525B',
      x: leftX,
      y: 92,
      width: contentW,
      height: 24,
      textAlign: 'left',
      verticalAlign: 'middle',
    }),
    createDefaultLayer({
      id: 't2_name',
      name: 'Recipient Name',
      mode: 'dynamic',
      text: '{{Name}}',
      csvColumn: 'Name',
      fontFamily: 'Helvetica',
      fontSize: 44,
      fontWeight: 700,
      bold: true,
      color: '#09090B',
      x: leftX,
      y: 196,
      width: contentW,
      height: 68,
      textAlign: 'left',
      verticalAlign: 'middle',
      autoFit: true,
      minFontSize: 14,
    }),
    createDefaultLayer({
      id: 't2_course',
      name: 'Course Title',
      mode: 'dynamic',
      text: '{{Course}}',
      csvColumn: 'Course',
      fontFamily: 'Helvetica',
      fontSize: 22,
      fontWeight: 600,
      color: '#27272A',
      x: leftX,
      y: 300,
      width: contentW,
      height: 46,
      textAlign: 'left',
      verticalAlign: 'middle',
      autoFit: true,
      minFontSize: 11,
    }),
    createDefaultLayer({
      id: 't2_date',
      name: 'Date',
      mode: 'dynamic',
      text: 'Awarded on {{Date}}',
      csvColumn: 'Date',
      fontFamily: 'Helvetica',
      fontSize: 12,
      color: '#52525B',
      x: leftX,
      y: h - 108,
      width: 240,
      height: 24,
      textAlign: 'left',
      verticalAlign: 'middle',
      autoFit: true,
    }),
    createDefaultLayer({
      id: 't2_id',
      name: 'Certificate ID',
      mode: 'dynamic',
      text: 'Credential ID: {{Certificate ID}}',
      csvColumn: 'Certificate ID',
      fontFamily: 'Helvetica',
      fontSize: 11,
      color: '#52525B',
      x: w - 310,
      y: h - 108,
      width: 246,
      height: 24,
      textAlign: 'right',
      verticalAlign: 'middle',
      autoFit: true,
    }),
  ];
}

function buildTemplate03Layers(w: number, h: number): TextLayer[] {
  const padX = 64;
  const contentW = w - padX * 2;
  return [
    createDefaultLayer({
      id: 't3_kicker',
      name: 'Header Label',
      mode: 'static',
      text: 'CERTIFICATE OF RECOGNITION',
      fontFamily: 'Times New Roman',
      fontSize: 14,
      fontWeight: 700,
      bold: true,
      letterSpacing: 2.5,
      color: '#27272A',
      x: padX,
      y: 126,
      width: contentW,
      height: 28,
      textAlign: 'center',
      verticalAlign: 'middle',
    }),
    createDefaultLayer({
      id: 't3_intro',
      name: 'Presented To',
      mode: 'static',
      text: 'PRESENTED TO',
      fontFamily: 'Arial',
      fontSize: 11,
      letterSpacing: 2,
      color: '#71717A',
      x: padX,
      y: 254,
      width: contentW,
      height: 22,
      textAlign: 'center',
      verticalAlign: 'middle',
    }),
    createDefaultLayer({
      id: 't3_name',
      name: 'Recipient Name',
      mode: 'dynamic',
      text: '{{Name}}',
      csvColumn: 'Name',
      fontFamily: 'Times New Roman',
      fontSize: 38,
      fontWeight: 700,
      bold: true,
      color: '#09090B',
      x: padX,
      y: 292,
      width: contentW,
      height: 66,
      textAlign: 'center',
      verticalAlign: 'middle',
      autoFit: true,
      minFontSize: 14,
    }),
    createDefaultLayer({
      id: 't3_course',
      name: 'Course Title',
      mode: 'dynamic',
      text: '{{Course}}',
      csvColumn: 'Course',
      fontFamily: 'Times New Roman',
      fontSize: 20,
      italic: true,
      color: '#27272A',
      x: padX,
      y: 410,
      width: contentW,
      height: 46,
      textAlign: 'center',
      verticalAlign: 'middle',
      autoFit: true,
      minFontSize: 11,
    }),
    createDefaultLayer({
      id: 't3_date',
      name: 'Date',
      mode: 'dynamic',
      text: '{{Date}}',
      csvColumn: 'Date',
      fontFamily: 'Arial',
      fontSize: 11,
      color: '#3F3F46',
      x: 74,
      y: h - 140,
      width: 180,
      height: 24,
      textAlign: 'center',
      verticalAlign: 'middle',
      autoFit: true,
    }),
    createDefaultLayer({
      id: 't3_id',
      name: 'Certificate ID',
      mode: 'dynamic',
      text: '{{Certificate ID}}',
      csvColumn: 'Certificate ID',
      fontFamily: 'Arial',
      fontSize: 11,
      color: '#3F3F46',
      x: w - 254,
      y: h - 140,
      width: 180,
      height: 24,
      textAlign: 'center',
      verticalAlign: 'middle',
      autoFit: true,
    }),
  ];
}

async function generatePlaceholderPdf(
  variant: 1 | 2 | 3,
): Promise<{ bytes: Uint8Array; widthPt: number; heightPt: number }> {
  const doc = await PDFDocument.create();
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);

  if (variant === 1) {
    const w = 842;
    const h = 595;
    const page = doc.addPage([w, h]);
    page.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(1, 1, 1) });
    page.drawRectangle({
      x: 24,
      y: 24,
      width: w - 48,
      height: h - 48,
      borderColor: rgb(0.09, 0.09, 0.1),
      borderWidth: 1.5,
    });
    page.drawRectangle({
      x: 32,
      y: 32,
      width: w - 64,
      height: h - 64,
      borderColor: rgb(0.75, 0.75, 0.78),
      borderWidth: 0.75,
    });
    page.drawLine({
      start: { x: 240, y: h - 128 },
      end: { x: w - 240, y: h - 128 },
      thickness: 0.75,
      color: rgb(0.75, 0.75, 0.78),
    });
    page.drawLine({
      start: { x: 110, y: 92 },
      end: { x: 300, y: 92 },
      thickness: 0.75,
      color: rgb(0.45, 0.45, 0.48),
    });
    page.drawLine({
      start: { x: w - 300, y: 92 },
      end: { x: w - 110, y: 92 },
      thickness: 0.75,
      color: rgb(0.45, 0.45, 0.48),
    });
    page.drawText('ISSUE DATE', {
      x: 178,
      y: 78,
      size: 8,
      font: helvetica,
      color: rgb(0.45, 0.45, 0.48),
    });
    page.drawText('CERTIFICATE ID', {
      x: w - 242,
      y: 78,
      size: 8,
      font: helvetica,
      color: rgb(0.45, 0.45, 0.48),
    });
    return { bytes: await doc.save(), widthPt: w, heightPt: h };
  }

  if (variant === 2) {
    const w = 792;
    const h = 612;
    const page = doc.addPage([w, h]);
    page.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(0.99, 0.99, 0.99) });
    page.drawRectangle({ x: 0, y: 0, width: 52, height: h, color: rgb(0.08, 0.08, 0.09) });
    page.drawLine({
      start: { x: 112, y: h - 134 },
      end: { x: 212, y: h - 134 },
      thickness: 2,
      color: rgb(0.09, 0.09, 0.1),
    });
    page.drawLine({
      start: { x: 112, y: 126 },
      end: { x: w - 64, y: 126 },
      thickness: 0.75,
      color: rgb(0.84, 0.84, 0.86),
    });
    return { bytes: await doc.save(), widthPt: w, heightPt: h };
  }

  const w = 595;
  const h = 842;
  const page = doc.addPage([w, h]);
  page.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(1, 1, 1) });
  page.drawRectangle({
    x: 28,
    y: 28,
    width: w - 56,
    height: h - 56,
    borderColor: rgb(0.12, 0.12, 0.14),
    borderWidth: 1.25,
  });
  page.drawLine({
    start: { x: 120, y: h - 178 },
    end: { x: w - 120, y: h - 178 },
    thickness: 0.75,
    color: rgb(0.7, 0.7, 0.73),
  });
  page.drawLine({
    start: { x: 74, y: 110 },
    end: { x: 254, y: 110 },
    thickness: 0.75,
    color: rgb(0.45, 0.45, 0.48),
  });
  page.drawLine({
    start: { x: w - 254, y: 110 },
    end: { x: w - 74, y: 110 },
    thickness: 0.75,
    color: rgb(0.45, 0.45, 0.48),
  });
  page.drawText('DATE', {
    x: 152,
    y: 94,
    size: 8,
    font: helvetica,
    color: rgb(0.45, 0.45, 0.48),
  });
  page.drawText('CREDENTIAL ID', {
    x: w - 196,
    y: 94,
    size: 8,
    font: helvetica,
    color: rgb(0.45, 0.45, 0.48),
  });
  return { bytes: await doc.save(), widthPt: w, heightPt: h };
}

function createFallbackPreviewAndThumb(
  widthPt: number,
  heightPt: number,
): { previewDataUrl: string; thumbnailDataUrl: string } {
  const w = Math.max(100, Math.round(widthPt));
  const h = Math.max(100, Math.round(heightPt));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  const previewDataUrl = canvas.toDataURL('image/png');

  const thumbW = Math.min(320, w);
  const thumbH = Math.max(1, Math.round((thumbW * h) / w));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbW;
  thumbCanvas.height = thumbH;
  thumbCanvas.getContext('2d')!.drawImage(canvas, 0, 0, thumbW, thumbH);
  return {
    previewDataUrl,
    thumbnailDataUrl: thumbCanvas.toDataURL('image/jpeg', 0.85),
  };
}

export async function renderTemplatePreviewAndThumb(
  bytes: Uint8Array,
  mimeType: TemplateMimeType,
  widthPt: number,
  heightPt: number,
): Promise<{ previewDataUrl: string; thumbnailDataUrl: string }> {
  if (mimeType === 'application/pdf') {
    let pdf: Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']> | null =
      null;
    try {
      const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('PDF preview timeout')), 5000),
      );
      pdf = await Promise.race([loadingTask.promise, timeoutPromise]);
      const page = await pdf.getPage(1);
      const baseViewport = page.getViewport({ scale: 1 });

      const maxDim = Math.max(baseViewport.width, baseViewport.height);
      const previewScale = Math.min(3, Math.max(1.5, 2000 / maxDim));
      const previewViewport = page.getViewport({ scale: previewScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(previewViewport.width);
      canvas.height = Math.round(previewViewport.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport: previewViewport })
        .promise;
      const previewDataUrl = canvas.toDataURL('image/png');

      const thumbScale = Math.min(1, 320 / baseViewport.width);
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = Math.max(
        1,
        Math.round(baseViewport.width * thumbScale),
      );
      thumbCanvas.height = Math.max(
        1,
        Math.round(baseViewport.height * thumbScale),
      );
      const tCtx = thumbCanvas.getContext('2d')!;
      tCtx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.85);

      return { previewDataUrl, thumbnailDataUrl };
    } catch {
      return createFallbackPreviewAndThumb(widthPt, heightPt);
    } finally {
      if (pdf) {
        await pdf.destroy().catch(() => {});
      }
    }
  }

  // PNG or JPG
  const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
  const bitmap = await createImageBitmap(blob);
  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = bitmap.width;
  previewCanvas.height = bitmap.height;
  const ctx = previewCanvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  const previewDataUrl = previewCanvas.toDataURL(
    mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
    0.95,
  );

  const thumbW = Math.min(320, Math.round(widthPt));
  const thumbH = Math.max(1, Math.round((thumbW * heightPt) / widthPt));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbW;
  thumbCanvas.height = thumbH;
  const tCtx = thumbCanvas.getContext('2d')!;
  tCtx.drawImage(bitmap, 0, 0, thumbW, thumbH);
  const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.85);
  bitmap.close();

  return { previewDataUrl, thumbnailDataUrl };
}

function inferRasterPoints(naturalWidth: number, naturalHeight: number): {
  widthPt: number;
  heightPt: number;
} {
  const maxDim = Math.max(naturalWidth, naturalHeight);
  let assumedDpi = 96;
  if (maxDim >= 2200) {
    assumedDpi = 300;
  } else if (maxDim >= 1200) {
    assumedDpi = 150;
  }
  return {
    widthPt: Number(((naturalWidth * 72) / assumedDpi).toFixed(2)),
    heightPt: Number(((naturalHeight * 72) / assumedDpi).toFixed(2)),
  };
}

export async function createPlaceholderTemplates(): Promise<{
  templates: CertificateTemplate[];
  assets: TemplateAsset[];
}> {
  const configs: Array<{
    id: string;
    name: string;
    variant: 1 | 2 | 3;
    fileName: string;
    buildLayers: (w: number, h: number) => TextLayer[];
  }> = [
    {
      id: 'template_01',
      name: 'Template 01',
      variant: 1,
      fileName: 'template_01_classic_landscape.pdf',
      buildLayers: buildTemplate01Layers,
    },
    {
      id: 'template_02',
      name: 'Template 02',
      variant: 2,
      fileName: 'template_02_editorial_landscape.pdf',
      buildLayers: buildTemplate02Layers,
    },
    {
      id: 'template_03',
      name: 'Template 03',
      variant: 3,
      fileName: 'template_03_executive_portrait.pdf',
      buildLayers: buildTemplate03Layers,
    },
  ];

  const templates: CertificateTemplate[] = [];
  const assets: TemplateAsset[] = [];
  const now = Date.now();

  for (const cfg of configs) {
    const { bytes, widthPt, heightPt } = await generatePlaceholderPdf(cfg.variant);
    const { previewDataUrl, thumbnailDataUrl } =
      await renderTemplatePreviewAndThumb(
        bytes,
        'application/pdf',
        widthPt,
        heightPt,
      );
    const orientation: Orientation =
      widthPt >= heightPt ? 'landscape' : 'portrait';

    templates.push({
      id: cfg.id,
      name: cfg.name,
      fileName: cfg.fileName,
      mimeType: 'application/pdf',
      widthPt,
      heightPt,
      naturalWidth: Math.round(widthPt),
      naturalHeight: Math.round(heightPt),
      orientation,
      isPlaceholder: true,
      createdAt: now,
      updatedAt: now,
      layers: cfg.buildLayers(widthPt, heightPt),
    });

    assets.push({
      templateId: cfg.id,
      bytes,
      previewDataUrl,
      thumbnailDataUrl,
    });
  }

  return { templates, assets };
}

export async function parseUploadedTemplateFile(
  file: File,
  existingTemplate?: CertificateTemplate,
): Promise<{ template: CertificateTemplate; asset: TemplateAsset }> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const lower = file.name.toLowerCase();

  let mimeType: TemplateMimeType;
  if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
    mimeType = 'application/pdf';
  } else if (file.type === 'image/png' || lower.endsWith('.png')) {
    mimeType = 'image/png';
  } else if (
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg')
  ) {
    mimeType = 'image/jpeg';
  } else {
    throw new Error('Unsupported template format. Upload a PDF, PNG, or JPG file.');
  }

  let widthPt = 842;
  let heightPt = 595;
  let naturalWidth = 842;
  let naturalHeight = 595;

  if (mimeType === 'application/pdf') {
    const doc = await PDFDocument.load(bytes);
    const page = doc.getPage(0);
    const size = page.getSize();
    widthPt = Number(size.width.toFixed(2));
    heightPt = Number(size.height.toFixed(2));
    naturalWidth = Math.round(widthPt);
    naturalHeight = Math.round(heightPt);
  } else {
    const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
    const bitmap = await createImageBitmap(blob);
    naturalWidth = bitmap.width;
    naturalHeight = bitmap.height;
    bitmap.close();
    const inferred = inferRasterPoints(naturalWidth, naturalHeight);
    widthPt = inferred.widthPt;
    heightPt = inferred.heightPt;
  }

  const orientation: Orientation =
    widthPt >= heightPt ? 'landscape' : 'portrait';
  const id =
    existingTemplate?.id ||
    `template_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const { previewDataUrl, thumbnailDataUrl } =
    await renderTemplatePreviewAndThumb(bytes, mimeType, widthPt, heightPt);

  const defaultName =
    existingTemplate?.name ||
    file.name.replace(/\.(pdf|png|jpe?g)$/i, '').slice(0, 48) ||
    'New Template';

  const layers = existingTemplate?.layers
    ? existingTemplate.layers.map((l) => ({ ...l }))
    : buildTemplate01Layers(widthPt, heightPt);

  const now = Date.now();
  const template: CertificateTemplate = {
    id,
    name: defaultName,
    fileName: file.name,
    mimeType,
    widthPt,
    heightPt,
    naturalWidth,
    naturalHeight,
    orientation,
    isPlaceholder: false,
    createdAt: existingTemplate?.createdAt ?? now,
    updatedAt: now,
    layers,
  };

  return {
    template,
    asset: {
      templateId: id,
      bytes,
      previewDataUrl,
      thumbnailDataUrl,
    },
  };
}

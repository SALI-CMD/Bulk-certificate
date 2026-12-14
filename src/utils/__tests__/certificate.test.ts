import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PDFDict, PDFDocument, PDFName, PDFNumber, rgb, StandardFonts } from 'pdf-lib';
import JSZip from 'jszip';
import {
  analyzeCsvDataset,
  createSampleDataset,
  parseCsvText,
} from '../csvUtils';
import {
  buildCertificateFilename,
  buildCurrentCertificateFilename,
} from '../filenameUtils';
import {
  applyTextTransform,
  mergeLayerWithOverride,
  resolveLayerText,
} from '../textUtils';
import { computeFittedTextLayout } from '../textLayout';
import {
  inspectFontEmbedding,
  getStandardSystemFontEntries,
  isInterFamilyOrOptical,
} from '../fontManager';
import { createDefaultLayer } from '../templateManager';
import {
  generateSingleCertificatePdf,
  runBulkCertificateExport,
} from '../pdfExporter';
import {
  embedPreparedBackground,
  renderCertificatePageCore,
  savePdfWithFontFix,
} from '../pdfRendererCore';
import fontkit from '@pdf-lib/fontkit';
import type { CertificateTemplate, ExportSettings, RecipientOverridesMap } from '../../types';

// 1x1 white PNG
const ONE_BY_ONE_PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
  0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xff, 0xff, 0x3f,
  0x00, 0x05, 0xfe, 0x02, 0xfe, 0xdc, 0xcc, 0x59, 0xe7, 0x00, 0x00, 0x00,
  0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

async function makeMinimalPdfBytes(width = 842, height = 595): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([width, height]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawRectangle({ x: 20, y: 20, width: width - 40, height: height - 40, borderWidth: 1, borderColor: rgb(0, 0, 0) });
  page.drawText('TEMPLATE', { x: 40, y: height - 50, size: 12, font });
  return doc.save();
}

function makeFakeSfntWithFsType(fsType: number): Uint8Array {
  // Minimal SFNT header (12 bytes) + 1 table record ('OS/2', 16 bytes) + OS/2 table (10 bytes)
  const buf = new Uint8Array(12 + 16 + 10);
  const view = new DataView(buf.buffer);
  view.setUint32(0, 0x00010000, false); // TrueType sfVersion
  view.setUint16(4, 1, false); // numTables = 1
  // 'OS/2' tag
  buf[12] = 0x4f;
  buf[13] = 0x53;
  buf[14] = 0x2f;
  buf[15] = 0x32;
  view.setUint32(12 + 8, 28, false); // offset
  view.setUint32(12 + 12, 10, false); // length
  view.setUint16(28 + 8, fsType, false); // fsType at OS/2 + 8
  return buf;
}

describe('CSV parsing & diagnostics', () => {
  it('parses UTF-8 Unicode characters and detects missing/duplicate entries', () => {
    const csvText = [
      '\uFEFFName,Course,Date,Certificate ID',
      'Muhammed Ashad,Web Engineering,2026-12-01,CERT-01',
      'José García-López,,2026-12-01,CERT-01',
      'Muhammed Ashad,Web Engineering,2026-12-01,CERT-01',
    ].join('\n');

    const dataset = parseCsvText(csvText, 'test.csv');
    expect(dataset.headers).toEqual(['Name', 'Course', 'Date', 'Certificate ID']);
    expect(dataset.rows).toHaveLength(3);
    expect(dataset.rows[1].data['Name']).toBe('José García-López');

    const diag = analyzeCsvDataset(dataset);
    expect(diag.missingCells).toHaveLength(1);
    expect(diag.missingCells[0].column).toBe('Course');
    expect(diag.duplicateRows).toEqual([0, 2]);
    expect(diag.duplicateFieldValues.some((d) => d.column === 'Certificate ID')).toBe(true);
  });
});

describe('Text transformation, dynamic mapping & auto-fit', () => {
  it('applies text transforms and replaces dynamic placeholders', () => {
    const layer = createDefaultLayer({
      name: 'Recipient Name',
      mode: 'dynamic',
      text: 'Awarded to {{Name}}',
      csvColumn: 'Name',
      textTransform: 'titlecase',
    });

    expect(resolveLayerText(layer, { Name: 'muhammed ashad' })).toBe(
      'Awarded To Muhammed Ashad',
    );
    expect(applyTextTransform('hello world. second sentence', 'sentencecase')).toBe(
      'Hello world. Second sentence',
    );
    expect(applyTextTransform('hello', 'uppercase')).toBe('HELLO');
  });

  it('shrinks font size automatically when text is too long for text box', () => {
    const layer = createDefaultLayer({
      name: 'Name',
      fontSize: 42,
      minFontSize: 10,
      width: 220,
      height: 50,
      autoFit: true,
    });
    const fakeMeasurer = {
      measureTextWidth: (t: string, sz: number) => t.length * sz * 0.6,
    };
    const res = computeFittedTextLayout(
      'Alexander Bartholomew Montgomery-Wellington III',
      layer,
      fakeMeasurer,
    );
    expect(res.fontSize).toBeLessThan(42);
    expect(res.fontSize).toBeGreaterThanOrEqual(10);
  });
});

describe('Automatic file naming & deduplication', () => {
  it('formats and deduplicates filenames cleanly', () => {
    const settings: ExportSettings = {
      quality: 'high',
      filenamePreset: '{Name}',
      customFilenamePattern: '',
    };
    const used = new Set<string>();
    expect(buildCertificateFilename({ Name: 'Muhammed Ashad' }, 0, settings, used)).toBe(
      'Muhammed_Ashad.pdf',
    );
    expect(buildCertificateFilename({ Name: 'Fathima Naheeda' }, 1, settings, used)).toBe(
      'Fathima_Naheeda.pdf',
    );
    expect(buildCertificateFilename({ Name: 'Muhammed Ashad' }, 2, settings, used)).toBe(
      'Muhammed_Ashad_2.pdf',
    );
  });
});

describe('Font embedding permission inspection', () => {
  it('flags restricted license fsType=0x0002 as non-embeddable and detects CFF vs TTF', () => {
    const restricted = inspectFontEmbedding(makeFakeSfntWithFsType(0x0002));
    expect(restricted.embeddable).toBe(false);
    expect(restricted.isCFF).toBe(false);
    expect(restricted.warning).toBeTruthy();

    const editable = inspectFontEmbedding(makeFakeSfntWithFsType(0x0008));
    expect(editable.embeddable).toBe(true);
    expect(editable.isCFF).toBe(false);

    const otf = makeFakeSfntWithFsType(0x0008);
    new DataView(otf.buffer).setUint32(0, 0x4f54544f, false); // 'OTTO'
    expect(inspectFontEmbedding(otf).isCFF).toBe(true);
  });
});

describe('PDF export: individual, combined, ZIP & per-recipient overrides', () => {
  it('generates valid single PDF, combined PDF, and bulk ZIP preserving dimensions & order', async () => {
    const templateBytes = await makeMinimalPdfBytes(842, 595);
    const template: CertificateTemplate = {
      id: 'tpl_1',
      name: 'Template 01',
      fileName: 't1.pdf',
      mimeType: 'application/pdf',
      widthPt: 842,
      heightPt: 595,
      naturalWidth: 842,
      naturalHeight: 595,
      orientation: 'landscape',
      isPlaceholder: true,
      createdAt: 1,
      updatedAt: 1,
      layers: [
        createDefaultLayer({
          id: 'l_name',
          name: 'Name',
          mode: 'dynamic',
          text: '{{Name}}',
          csvColumn: 'Name',
          fontFamily: 'Helvetica',
          fontSize: 32,
          x: 80,
          y: 220,
          width: 682,
          height: 60,
          autoFit: true,
        }),
      ],
    };

    const dataset = createSampleDataset();
    const fonts = getStandardSystemFontEntries();
    const overrides: RecipientOverridesMap = {
      tpl_1: {
        [dataset.rows[0].id]: {
          l_name: { fontSize: 28, color: '#333333' },
        },
      },
    };

    // Verify per-recipient override does not affect row 1
    const mergedRow0 = mergeLayerWithOverride(
      template.layers[0],
      overrides.tpl_1[dataset.rows[0].id]?.l_name,
    );
    const mergedRow1 = mergeLayerWithOverride(
      template.layers[0],
      overrides.tpl_1[dataset.rows[1].id]?.l_name,
    );
    expect(mergedRow0.fontSize).toBe(28);
    expect(mergedRow1.fontSize).toBe(32);

    // 1. Single PDF export
    const single = await generateSingleCertificatePdf(
      template,
      templateBytes,
      dataset.rows[0],
      overrides,
      fonts,
      'high',
    );
    const loadedSingle = await PDFDocument.load(single.bytes);
    expect(loadedSingle.getPageCount()).toBe(1);
    expect(loadedSingle.getPage(0).getSize()).toEqual({ width: 842, height: 595 });

    // 2. Combined PDF export
    const controller = new AbortController();
    const combinedRes = await runBulkCertificateExport({
      mode: 'all-combined',
      template,
      templateBytes,
      rows: dataset.rows,
      overrides,
      availableFonts: fonts,
      exportSettings: {
        quality: 'high',
        filenamePreset: '{Name}',
        customFilenamePattern: '',
      },
      onProgress: () => {},
      signal: controller.signal,
    });
    expect(combinedRes.status).toBe('completed');
    expect(combinedRes.completed).toBe(dataset.rows.length);
    expect(combinedRes.downloadFilename).toBe('All_Certificates.pdf');
    const combinedBuf = await combinedRes.downloadBlob!.arrayBuffer();
    const loadedCombined = await PDFDocument.load(combinedBuf);
    expect(loadedCombined.getPageCount()).toBe(dataset.rows.length);

    // 3. Bulk ZIP export
    const zipRes = await runBulkCertificateExport({
      mode: 'all-zip',
      template,
      templateBytes,
      rows: dataset.rows,
      overrides,
      availableFonts: fonts,
      exportSettings: {
        quality: 'medium',
        filenamePreset: '{Name}',
        customFilenamePattern: '',
      },
      onProgress: () => {},
      signal: controller.signal,
    });
    expect(zipRes.status).toBe('completed');
    expect(zipRes.downloadFilename).toBe('Bulk_Certificates.zip');
    const zipBuf = await zipRes.downloadBlob!.arrayBuffer();
    const loadedZip = await JSZip.loadAsync(zipBuf);
    const filenames = Object.keys(loadedZip.files);
    expect(filenames).toContain('Muhammed_Ashad.pdf');
    expect(filenames).toContain('Fathima_Naheeda.pdf');
    expect(filenames).toContain('Mohammed_Ali.pdf');
    expect(filenames).toHaveLength(dataset.rows.length);
  });

  it('embeds PNG backgrounds and supports portrait dimensions and custom filename patterns', async () => {
    const pngTemplate: CertificateTemplate = {
      id: 'tpl_portrait',
      name: 'Template 03',
      fileName: 'bg.png',
      mimeType: 'image/png',
      widthPt: 595,
      heightPt: 842,
      naturalWidth: 1190,
      naturalHeight: 1684,
      orientation: 'portrait',
      isPlaceholder: false,
      createdAt: 1,
      updatedAt: 1,
      layers: [
        createDefaultLayer({
          id: 'l_course',
          name: 'Course',
          mode: 'dynamic',
          text: '{{Course}}',
          csvColumn: 'Course',
          fontFamily: 'Times New Roman',
          fontSize: 24,
          x: 60,
          y: 350,
          width: 475,
          height: 50,
        }),
      ],
    };

    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    const page = doc.addPage([pngTemplate.widthPt, pngTemplate.heightPt]);
    const bgRes = await embedPreparedBackground(doc, {
      kind: 'png',
      bytes: ONE_BY_ONE_PNG,
    });
    const dataset = createSampleDataset();
    await renderCertificatePageCore(
      doc,
      page,
      pngTemplate,
      bgRes,
      dataset.rows[0].data,
      undefined,
      new Map(),
      getStandardSystemFontEntries(),
      async () => ({}),
    );
    const outBytes = await doc.save();
    const loaded = await PDFDocument.load(outBytes);
    expect(loaded.getPage(0).getSize()).toEqual({ width: 595, height: 842 });

    expect(
      buildCertificateFilename(dataset.rows[0].data, 0, {
        quality: 'high',
        filenamePreset: '{Name}_{Certificate ID}',
        customFilenamePattern: '',
      }),
    ).toBe('Muhammed_Ashad_CERT-2026-001.pdf');
  });

  it('embeds bundled static Inter-Bold.ttf with subset=false, clean BaseFont, and FontFile2 Length1', async () => {
    const regularBytes = new Uint8Array(
      readFileSync(resolve(process.cwd(), 'public/fonts/Inter-Regular.ttf')),
    );
    const boldBytes = new Uint8Array(
      readFileSync(resolve(process.cwd(), 'public/fonts/Inter-Bold.ttf')),
    );

    const regInspect = inspectFontEmbedding(regularBytes);
    const boldInspect = inspectFontEmbedding(boldBytes);
    expect(regInspect.embeddable).toBe(true);
    expect(regInspect.isVariable).toBe(false);
    expect(regInspect.isCFF).toBe(false);
    expect(boldInspect.embeddable).toBe(true);
    expect(boldInspect.isVariable).toBe(false);
    expect(boldInspect.isCFF).toBe(false);
    expect(boldInspect.postscriptName).toBe('Inter-Bold');
    expect(isInterFamilyOrOptical('Inter 24pt')).toBe(true);
    expect(isInterFamilyOrOptical('Inter24pt-Bold')).toBe(true);

    const tplBytes = await makeMinimalPdfBytes(842, 595);
    const tpl: CertificateTemplate = {
      id: 'tpl_inter',
      name: 'Inter Test',
      fileName: 't.pdf',
      mimeType: 'application/pdf',
      widthPt: 842,
      heightPt: 595,
      naturalWidth: 842,
      naturalHeight: 595,
      orientation: 'landscape',
      isPlaceholder: false,
      createdAt: 1,
      updatedAt: 1,
      layers: [
        createDefaultLayer({
          id: 'l_inter',
          name: 'Recipient',
          mode: 'dynamic',
          text: '{{Name}}',
          csvColumn: 'Name',
          fontFamily: 'Inter',
          bold: true,
          fontWeight: 700,
          fontSize: 36,
          x: 80,
          y: 220,
          width: 682,
          height: 60,
        }),
      ],
    };

    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    const page = doc.addPage([842, 595]);
    const bg = await embedPreparedBackground(doc, { kind: 'pdf', bytes: tplBytes });
    await renderCertificatePageCore(
      doc,
      page,
      tpl,
      bg,
      { Name: 'Muhammed Ashad' },
      undefined,
      new Map(),
      getStandardSystemFontEntries(),
      async () => ({ bytes: boldBytes }),
    );
    const outBytes = await savePdfWithFontFix(doc);

    const loaded = await PDFDocument.load(outBytes);
    let foundInterBoldDescriptor = false;
    let length1Value = 0;

    for (const [, obj] of loaded.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFDict)) continue;
      if (obj.get(PDFName.of('Type'))?.toString() === '/FontDescriptor') {
        const fontName = obj.get(PDFName.of('FontName'))?.toString();
        if (fontName === '/Inter-Bold') {
          foundInterBoldDescriptor = true;
          const ff2Ref = obj.get(PDFName.of('FontFile2'));
          const ff2 = ff2Ref ? loaded.context.lookup(ff2Ref) : undefined;
          if (ff2 && 'dict' in ff2) {
            const l1 = (ff2 as { dict: PDFDict }).dict.get(PDFName.of('Length1'));
            if (l1 instanceof PDFNumber) {
              length1Value = l1.asNumber();
            }
          }
        }
      }
    }

    expect(foundInterBoldDescriptor).toBe(true);
    expect(length1Value).toBe(boldBytes.length);
  });

  it('supports manual certificate PDF generation and filename resolution without CSV data', async () => {
    const tplBytes = await makeMinimalPdfBytes(842, 595);
    const tpl: CertificateTemplate = {
      id: 'tpl_manual',
      name: 'Manual Test',
      fileName: 'm.pdf',
      mimeType: 'application/pdf',
      widthPt: 842,
      heightPt: 595,
      naturalWidth: 842,
      naturalHeight: 595,
      orientation: 'landscape',
      isPlaceholder: true,
      createdAt: 1,
      updatedAt: 1,
      layers: [
        createDefaultLayer({
          id: 'm_name',
          name: 'Recipient Name',
          mode: 'dynamic',
          text: '{{Name}}',
          csvColumn: 'Name',
          manualText: 'FATHIMATHUL HIBA CK',
          fontFamily: 'Helvetica',
          fontSize: 34,
          x: 80,
          y: 220,
          width: 682,
          height: 60,
        }),
        createDefaultLayer({
          id: 'm_course',
          name: 'Course Title',
          mode: 'dynamic',
          text: '{{Course}}',
          csvColumn: 'Course',
          fontFamily: 'Helvetica',
          fontSize: 20,
          x: 80,
          y: 300,
          width: 682,
          height: 40,
        }),
        createDefaultLayer({
          id: 'm_static',
          name: 'Header',
          mode: 'static',
          text: 'CERTIFICATE OF ACHIEVEMENT',
          fontFamily: 'Helvetica',
          fontSize: 14,
          x: 80,
          y: 90,
          width: 682,
          height: 24,
        }),
      ],
    };

    const manualData = {
      Name: 'FATHIMATHUL HIBA CK',
      Course: 'Financial Accounting & Power BI',
    };

    expect(resolveLayerText(tpl.layers[0], undefined, manualData)).toBe(
      'FATHIMATHUL HIBA CK',
    );
    expect(resolveLayerText(tpl.layers[1], undefined, manualData)).toBe(
      'Financial Accounting & Power BI',
    );
    expect(resolveLayerText(tpl.layers[2], undefined, manualData)).toBe(
      'CERTIFICATE OF ACHIEVEMENT',
    );

    const settings: ExportSettings = {
      quality: 'high',
      filenamePreset: '{Name}',
      customFilenamePattern: '',
    };

    expect(
      buildCurrentCertificateFilename(
        tpl.layers,
        undefined,
        manualData,
        settings,
      ),
    ).toBe('FATHIMATHUL_HIBA_CK.pdf');

    // Empty manual state falls back to Certificate.pdf
    const emptyLayers = [
      createDefaultLayer({
        id: 'empty_name',
        name: 'Recipient Name',
        mode: 'dynamic',
        text: '{{Name}}',
        csvColumn: 'Name',
      }),
    ];
    expect(
      buildCurrentCertificateFilename(emptyLayers, undefined, {}, settings),
    ).toBe('Certificate.pdf');

    // Generate single PDF without any CSV row
    const pdfRes = await generateSingleCertificatePdf(
      tpl,
      tplBytes,
      undefined,
      {},
      getStandardSystemFontEntries(),
      'high',
      manualData,
    );
    const loadedPdf = await PDFDocument.load(pdfRes.bytes);
    expect(loadedPdf.getPageCount()).toBe(1);
    expect(loadedPdf.getPage(0).getSize()).toEqual({ width: 842, height: 595 });
  });
});

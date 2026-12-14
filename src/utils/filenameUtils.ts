import type { ExportSettings, TextLayer } from '../types';
import { resolveLayerText, resolveRowValue } from './textUtils';

const INVALID_FILENAME_CHARS = /[\\/:*?"<>|\x00-\x1F]/g;

export function sanitizeFilenameSegment(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(INVALID_FILENAME_CHARS, '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+|[._]+$/g, '');
}

export function getPatternTemplate(settings: ExportSettings): string {
  if (settings.filenamePreset === 'custom') {
    return settings.customFilenamePattern.trim() || '{Name}';
  }
  return settings.filenamePreset;
}

export function buildCertificateFilename(
  rowData: Record<string, string>,
  rowIndex: number,
  settings: ExportSettings,
  usedNames?: Set<string>,
): string {
  const pattern = getPatternTemplate(settings);

  const interpolated = pattern.replace(/\{([^}]+)\}/g, (_m, col: string) => {
    return resolveRowValue(rowData, col);
  });

  let base = sanitizeFilenameSegment(interpolated);
  if (!base) {
    const fallbackName = sanitizeFilenameSegment(
      resolveRowValue(rowData, 'Name'),
    );
    base = fallbackName || `Certificate_${rowIndex + 1}`;
  }

  let candidate = `${base}.pdf`;
  if (usedNames) {
    let suffix = 2;
    while (usedNames.has(candidate.toLowerCase())) {
      candidate = `${base}_${suffix}.pdf`;
      suffix += 1;
    }
    usedNames.add(candidate.toLowerCase());
  }

  return candidate;
}

export function buildCurrentCertificateFilename(
  layers: TextLayer[],
  rowData: Record<string, string> | undefined,
  manualData: Record<string, string> | undefined,
  settings: ExportSettings,
  rowIndex = 0,
): string {
  if (rowData) {
    const pattern = getPatternTemplate(settings);
    const interpolated = pattern.replace(/\{([^}]+)\}/g, (_m, col: string) => {
      return resolveRowValue(rowData, col);
    });
    const base =
      sanitizeFilenameSegment(interpolated) ||
      sanitizeFilenameSegment(resolveRowValue(rowData, 'Name'));
    return base ? `${base}.pdf` : 'Certificate.pdf';
  }

  const manualNameValue = resolveRowValue(manualData, 'Name').trim();
  if (manualNameValue) {
    const clean = sanitizeFilenameSegment(manualNameValue);
    if (clean) return `${clean}.pdf`;
  }

  const nameLayer =
    layers.find((l) => l.csvColumn?.trim().toLowerCase() === 'name') ??
    layers.find((l) => /\{\{\s*name\s*\}\}/i.test(l.text)) ??
    layers.find((l) => /\bname\b/i.test(l.name));

  if (nameLayer) {
    const resolved = resolveLayerText(nameLayer, undefined, manualData).trim();
    if (resolved && !/^\{\{.*\}\}$/.test(resolved)) {
      const clean = sanitizeFilenameSegment(resolved);
      if (clean) return `${clean}.pdf`;
    }
  }

  void rowIndex;
  return 'Certificate.pdf';
}

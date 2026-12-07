import type { ExportSettings } from '../types';
import { resolveRowValue } from './textUtils';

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

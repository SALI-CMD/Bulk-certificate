import type { TextLayer, TextTransform } from '../types';

export function applyTextTransform(
  text: string,
  transform: TextTransform,
): string {
  if (!text) return '';
  switch (transform) {
    case 'uppercase':
      return text.toUpperCase();
    case 'lowercase':
      return text.toLowerCase();
    case 'titlecase':
      return text.replace(/\S+/g, (word) => {
        const chars = Array.from(word);
        if (chars.length === 0) return word;
        return (
          chars[0].toLocaleUpperCase() +
          chars.slice(1).join('').toLocaleLowerCase()
        );
      });
    case 'sentencecase': {
      const lower = text.toLocaleLowerCase();
      return lower.replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_m, prefix, ch) => {
        return `${prefix}${ch.toLocaleUpperCase()}`;
      });
    }
    case 'none':
    default:
      return text;
  }
}

export function resolveRowValue(
  rowData: Record<string, string> | undefined,
  columnName: string,
): string {
  if (!rowData) return '';
  if (Object.prototype.hasOwnProperty.call(rowData, columnName)) {
    return rowData[columnName] ?? '';
  }
  const normalizedTarget = columnName.trim().toLowerCase();
  for (const [key, val] of Object.entries(rowData)) {
    if (key.trim().toLowerCase() === normalizedTarget) {
      return val ?? '';
    }
  }
  return '';
}

export function resolveLayerText(
  layer: TextLayer,
  rowData?: Record<string, string>,
  manualData?: Record<string, string>,
): string {
  let raw = layer.text ?? '';
  const hasPlaceholders = /\{\{[^}]+\}\}/.test(raw);

  if (rowData) {
    if (layer.mode === 'dynamic') {
      if (hasPlaceholders) {
        raw = raw.replace(/\{\{([^}]+)\}\}/g, (_match, col: string) => {
          return resolveRowValue(rowData, col);
        });
      } else if (layer.csvColumn) {
        raw = resolveRowValue(rowData, layer.csvColumn);
      }
    } else if (hasPlaceholders) {
      raw = raw.replace(/\{\{([^}]+)\}\}/g, (_match, col: string) => {
        return resolveRowValue(rowData, col);
      });
    }
  } else {
    // Manual mode (no CSV loaded)
    if (layer.manualText !== undefined) {
      raw = layer.manualText;
    } else if (layer.mode === 'dynamic') {
      if (hasPlaceholders) {
        raw = raw.replace(/\{\{([^}]+)\}\}/g, (_match, col: string) => {
          const val = resolveRowValue(manualData, col);
          return val.length > 0 ? val : `{{${col.trim()}}}`;
        });
      } else if (layer.csvColumn) {
        const val = resolveRowValue(manualData, layer.csvColumn);
        raw = val.length > 0 ? val : `{{${layer.csvColumn}}}`;
      }
    } else if (hasPlaceholders && manualData) {
      raw = raw.replace(/\{\{([^}]+)\}\}/g, (_match, col: string) => {
        const val = resolveRowValue(manualData, col);
        return val.length > 0 ? val : `{{${col.trim()}}}`;
      });
    }
  }

  return applyTextTransform(raw, layer.textTransform);
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16) || 0;
    const g = parseInt(cleaned[1] + cleaned[1], 16) || 0;
    const b = parseInt(cleaned[2] + cleaned[2], 16) || 0;
    return { r, g, b };
  }
  if (cleaned.length >= 6) {
    const r = parseInt(cleaned.slice(0, 2), 16) || 0;
    const g = parseInt(cleaned.slice(2, 4), 16) || 0;
    const b = parseInt(cleaned.slice(4, 6), 16) || 0;
    return { r, g, b };
  }
  return { r: 17, g: 17, b: 17 };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) =>
    Math.max(0, Math.min(255, Math.round(Number.isFinite(n) ? n : 0)));
  const toHex = (n: number) => clamp(n).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function mergeLayerWithOverride(
  layer: TextLayer,
  override?: Partial<TextLayer>,
): TextLayer {
  if (!override) return layer;
  return { ...layer, ...override };
}

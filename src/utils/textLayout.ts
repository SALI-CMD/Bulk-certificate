import type { TextLayer } from '../types';

let measureCtx: CanvasRenderingContext2D | null = null;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!measureCtx) {
    const canvas = document.createElement('canvas');
    measureCtx = canvas.getContext('2d');
  }
  return measureCtx;
}

export interface TextMeasurer {
  measureTextWidth: (text: string, fontSize: number) => number;
}

export function createCanvasTextMeasurer(layer: TextLayer): TextMeasurer {
  const ctx = getMeasureContext();
  const effectiveWeight = layer.bold ? Math.max(700, layer.fontWeight) : layer.fontWeight;
  const fontStyle = layer.italic ? 'italic' : 'normal';

  return {
    measureTextWidth(text: string, fontSize: number): number {
      if (!text) return 0;
      if (!ctx) {
        return text.length * fontSize * 0.55;
      }
      ctx.font = `${fontStyle} ${effectiveWeight} ${fontSize}px "${layer.fontFamily}", sans-serif`;
      const baseWidth = ctx.measureText(text).width;
      const charCount = Array.from(text).length;
      const extraLetter = Math.max(0, charCount - 1) * (layer.letterSpacing || 0);
      const spaceCount = (text.match(/ /g) || []).length;
      const extraWord = spaceCount * (layer.wordSpacing || 0);
      return (baseWidth + extraLetter + extraWord) * (layer.scaleX || 1);
    },
  };
}

export function wrapTextToWidth(
  text: string,
  maxWidth: number,
  fontSize: number,
  measurer: TextMeasurer,
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (para.length === 0) {
      lines.push('');
      continue;
    }

    const words = para.split(/(\s+)/);
    let currentLine = '';

    for (const token of words) {
      if (!token) continue;
      const candidate = currentLine + token;
      const candidateTrimmed = candidate.trimEnd();
      if (
        currentLine.trim().length > 0 &&
        measurer.measureTextWidth(candidateTrimmed, fontSize) > maxWidth
      ) {
        lines.push(currentLine.trimEnd());
        currentLine = token.trimStart();
      } else {
        currentLine = candidate;
      }
    }

    if (currentLine.length > 0 || lines.length === 0) {
      lines.push(currentLine.trimEnd());
    }
  }

  return lines.length > 0 ? lines : [''];
}

export interface AutoFitResult {
  fontSize: number;
  lines: string[];
}

export function computeFittedTextLayout(
  text: string,
  layer: TextLayer,
  measurer: TextMeasurer,
): AutoFitResult {
  const targetWidth = Math.max(10, layer.width);
  const targetHeight = Math.max(10, layer.height);
  const startSize = Math.max(6, layer.fontSize);
  const minSize = Math.max(4, Math.min(startSize, layer.minFontSize || 8));

  if (!layer.autoFit) {
    return {
      fontSize: startSize,
      lines: wrapTextToWidth(text, targetWidth, startSize, measurer),
    };
  }

  // Binary/step search from startSize down to minSize so text never overflows width or height
  let size = startSize;
  while (size >= minSize) {
    const lines = wrapTextToWidth(text, targetWidth, size, measurer);
    const totalHeight =
      lines.length * size * (layer.lineHeight || 1.2) * (layer.scaleY || 1);
    const widestLine = Math.max(
      0,
      ...lines.map((l) => measurer.measureTextWidth(l, size)),
    );

    if (totalHeight <= targetHeight + 0.5 && widestLine <= targetWidth + 0.5) {
      return { fontSize: size, lines };
    }

    const step = size > 24 ? 1 : 0.5;
    size -= step;
  }

  return {
    fontSize: minSize,
    lines: wrapTextToWidth(text, targetWidth, minSize, measurer),
  };
}

import { StandardFonts } from 'pdf-lib';
import type { FontEntry } from '../types';
import { listCustomFonts, saveCustomFont, deleteCustomFont } from './indexedDb';

export const SYSTEM_FONT_NAMES = [
  'Arial',
  'Calibri',
  'Aptos',
  'Helvetica',
  'Georgia',
  'Times New Roman',
  'Verdana',
  'Tahoma',
  'Cambria',
  'Garamond',
  'Century Gothic',
  'Trebuchet MS',
  'Segoe UI',
] as const;

const BUNDLED_INTER_FILES = [
  {
    id: 'bundled_inter_regular',
    url: '/fonts/Inter-Regular.ttf',
    family: 'Inter',
    fullName: 'Inter Regular',
    style: 'Regular',
    weight: 400,
    italic: false,
    postscriptName: 'Inter-Regular',
  },
  {
    id: 'bundled_inter_bold',
    url: '/fonts/Inter-Bold.ttf',
    family: 'Inter',
    fullName: 'Inter Bold',
    style: 'Bold',
    weight: 700,
    italic: false,
    postscriptName: 'Inter-Bold',
  },
  {
    id: 'bundled_inter_italic',
    url: '/fonts/Inter-Italic.ttf',
    family: 'Inter',
    fullName: 'Inter Italic',
    style: 'Italic',
    weight: 400,
    italic: true,
    postscriptName: 'Inter-Italic',
  },
  {
    id: 'bundled_inter_bold_italic',
    url: '/fonts/Inter-BoldItalic.ttf',
    family: 'Inter',
    fullName: 'Inter Bold Italic',
    style: 'Bold Italic',
    weight: 700,
    italic: true,
    postscriptName: 'Inter-BoldItalic',
  },
] as const;

export function isInterFamilyOrOptical(name: string): boolean {
  const n = name.trim().toLowerCase();
  return (
    n === 'inter' ||
    /^inter[\s_-]*(\d+pt|variable|tight|display|text)/.test(n)
  );
}

const SERIF_FAMILIES = new Set([
  'georgia',
  'times new roman',
  'cambria',
  'garamond',
  'times',
  'palatino',
  'book antiqua',
]);

const MONO_FAMILIES = new Set([
  'courier',
  'courier new',
  'consolas',
  'monaco',
  'menlo',
]);

export interface LocalFontFaceHandle {
  family: string;
  fullName: string;
  postscriptName: string;
  style: string;
  blob: () => Promise<Blob>;
}

declare global {
  interface Window {
    queryLocalFonts?: () => Promise<LocalFontFaceHandle[]>;
  }
}

export interface FontEmbeddingInspection {
  embeddable: boolean;
  warning?: string;
  familyName?: string;
  styleName?: string;
  postscriptName?: string;
  isCFF?: boolean;
  isVariable?: boolean;
  isWoff?: boolean;
  fsType?: number;
}

export function inspectFontEmbedding(bytes: Uint8Array): FontEmbeddingInspection {
  if (bytes.length < 12) {
    return {
      embeddable: false,
      warning: 'Invalid font file header.',
    };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sfVersion = view.getUint32(0, false);

  if (sfVersion === 0x774f4646 || sfVersion === 0x774f4632) {
    return {
      embeddable: false,
      isWoff: true,
      warning:
        'WOFF/WOFF2 web fonts cannot be embedded in PDFs. Please use a static TTF or OTF file.',
    };
  }

  const isValidSfnt =
    sfVersion === 0x00010000 || // TrueType
    sfVersion === 0x4f54544f || // OTTO (CFF OpenType)
    sfVersion === 0x74727565; // 'true'

  if (!isValidSfnt) {
    return {
      embeddable: false,
      warning: 'Unsupported font container (expected static TTF or OTF).',
    };
  }

  const numTables = view.getUint16(4, false);
  let os2Offset = 0;
  let os2Length = 0;
  let nameOffset = 0;
  let nameLength = 0;
  let hasCffTable = false;
  let hasFvarTable = false;

  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    if (rec + 16 > bytes.length) break;
    const tag = String.fromCharCode(
      bytes[rec],
      bytes[rec + 1],
      bytes[rec + 2],
      bytes[rec + 3],
    );
    const offset = view.getUint32(rec + 8, false);
    const length = view.getUint32(rec + 12, false);
    if (tag === 'OS/2') {
      os2Offset = offset;
      os2Length = length;
    } else if (tag === 'name') {
      nameOffset = offset;
      nameLength = length;
    } else if (tag === 'CFF ' || tag === 'CFF2') {
      hasCffTable = true;
    } else if (tag === 'fvar' || tag === 'gvar') {
      hasFvarTable = true;
    }
  }

  const isCFF = sfVersion === 0x4f54544f || hasCffTable;
  const isVariable = hasFvarTable;

  let familyName: string | undefined;
  let styleName: string | undefined;
  let postscriptName: string | undefined;

  if (nameOffset > 0 && nameLength >= 6 && nameOffset + nameLength <= bytes.length) {
    try {
      const count = view.getUint16(nameOffset + 2, false);
      const stringOffset = view.getUint16(nameOffset + 4, false);
      const strBase = nameOffset + stringOffset;
      for (let i = 0; i < count; i++) {
        const nr = nameOffset + 6 + i * 12;
        if (nr + 12 > bytes.length) break;
        const platformID = view.getUint16(nr, false);
        const nameID = view.getUint16(nr + 6, false);
        const len = view.getUint16(nr + 8, false);
        const off = view.getUint16(nr + 10, false);
        if (
          (nameID === 1 || nameID === 2 || nameID === 6 || nameID === 16) &&
          strBase + off + len <= bytes.length
        ) {
          const slice = bytes.subarray(strBase + off, strBase + off + len);
          let decoded = '';
          if (platformID === 3 || platformID === 0) {
            for (let j = 0; j + 1 < slice.length; j += 2) {
              decoded += String.fromCharCode((slice[j] << 8) | slice[j + 1]);
            }
          } else if (platformID === 1) {
            decoded = new TextDecoder('latin1').decode(slice);
          }
          decoded = decoded.replace(/\0/g, '').trim();
          if (decoded) {
            if (nameID === 16 || (nameID === 1 && !familyName)) {
              familyName = decoded;
            } else if (nameID === 2 && !styleName) {
              styleName = decoded;
            } else if (nameID === 6 && !postscriptName) {
              postscriptName = decoded.replace(/[^A-Za-z0-9_-]/g, '');
            }
          }
        }
      }
    } catch {
      // Ignore malformed name tables
    }
  }

  if (os2Offset > 0 && os2Length >= 10 && os2Offset + 10 <= bytes.length) {
    const fsType = view.getUint16(os2Offset + 8, false);
    const lowNibble = fsType & 0x000f;
    const isRestrictedOnly = lowNibble === 0x0002;
    const isBitmapOnly = (fsType & 0x0200) !== 0;

    if (isRestrictedOnly) {
      return {
        embeddable: false,
        fsType,
        familyName,
        styleName,
        postscriptName,
        isCFF,
        isVariable,
        warning:
          'Font license restricts PDF embedding (OS/2 fsType Restricted License). A fallback PDF font will be used on export.',
      };
    }

    if (isBitmapOnly) {
      return {
        embeddable: false,
        fsType,
        familyName,
        styleName,
        postscriptName,
        isCFF,
        isVariable,
        warning:
          'Font is marked bitmap-embedding only (OS/2 fsType 0x0200) and cannot be embedded as outlines in PDF.',
      };
    }

    if (isVariable) {
      return {
        embeddable: true,
        fsType,
        familyName,
        styleName,
        postscriptName,
        isCFF,
        isVariable,
        warning:
          'Variable font detected (fvar/gvar). Use a static TTF font for best Adobe Acrobat compatibility.',
      };
    }

    if ((fsType & 0x0100) !== 0) {
      return {
        embeddable: true,
        fsType,
        familyName,
        styleName,
        postscriptName,
        isCFF,
        isVariable,
        warning:
          'Font disallows subsetting (full font will be embedded in PDF).',
      };
    }

    return {
      embeddable: true,
      fsType,
      familyName,
      styleName,
      postscriptName,
      isCFF,
      isVariable,
    };
  }

  return {
    embeddable: true,
    familyName,
    styleName,
    postscriptName,
    isCFF,
    isVariable,
  };
}

export function getStandardSystemFontEntries(): FontEntry[] {
  return SYSTEM_FONT_NAMES.map((family) => ({
    id: `sys_${family.toLowerCase().replace(/\s+/g, '_')}`,
    family,
    fullName: family,
    style: 'Regular',
    weight: 400,
    italic: false,
    source: 'system',
    embeddable: true,
  }));
}

export function getStandardPdfFallback(
  fontFamily: string,
  bold: boolean,
  italic: boolean,
): StandardFonts {
  const lower = fontFamily.trim().toLowerCase();
  if (MONO_FAMILIES.has(lower)) {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (SERIF_FAMILIES.has(lower)) {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

class FontRegistry {
  private customBytes = new Map<string, Uint8Array>();
  private bundledEntries: FontEntry[] = [];
  private localHandles = new Map<string, LocalFontFaceHandle>();
  private localBytesCache = new Map<string, Uint8Array>();
  private loadedFaces = new Set<string>();

  async loadBundledStaticInterFonts(): Promise<FontEntry[]> {
    if (this.bundledEntries.length > 0) return this.bundledEntries;
    if (typeof fetch === 'undefined') return [];

    const entries: FontEntry[] = [];
    for (const item of BUNDLED_INTER_FILES) {
      try {
        const res = await fetch(item.url);
        if (!res.ok) continue;
        const buffer = await res.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const inspection = inspectFontEmbedding(bytes);
        if (!inspection.embeddable || inspection.isWoff) continue;

        const entry: FontEntry = {
          id: item.id,
          family: item.family,
          fullName: item.fullName,
          style: item.style,
          weight: item.weight,
          italic: item.italic,
          source: 'custom',
          embeddable: true,
          mimeType: 'font/ttf',
          postscriptName: item.postscriptName,
        };
        this.customBytes.set(item.id, bytes);
        await this.registerBrowserFontFace(entry, bytes);
        entries.push(entry);
      } catch {
        // Skip if asset fetch unavailable
      }
    }

    this.bundledEntries = entries;
    return entries;
  }

  private async ensureBundledInterVariantBytes(
    bold: boolean,
    italic: boolean,
  ): Promise<{ bytes?: Uint8Array; entry?: FontEntry }> {
    await this.loadBundledStaticInterFonts();
    const target =
      BUNDLED_INTER_FILES.find(
        (f) => (f.weight >= 700) === bold && f.italic === italic,
      ) ?? BUNDLED_INTER_FILES[0];
    const bytes = this.customBytes.get(target.id);
    const entry = this.bundledEntries.find((e) => e.id === target.id);
    return { bytes, entry };
  }

  async loadPersistedCustomFonts(): Promise<FontEntry[]> {
    const stored = await listCustomFonts();
    const entries: FontEntry[] = [];
    for (const item of stored) {
      const bytes = new Uint8Array(item.bytes);
      this.customBytes.set(item.id, bytes);
      await this.registerBrowserFontFace(item.entry, bytes);
      entries.push(item.entry);
    }
    return entries;
  }

  async registerCustomFontFile(file: File): Promise<FontEntry> {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const inspection = inspectFontEmbedding(bytes);
    if (inspection.isWoff) {
      throw new Error(
        'WOFF/WOFF2 web fonts are not supported for PDF embedding. Please upload a static .ttf or .otf font file.',
      );
    }

    const baseName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '');
    const family = inspection.familyName || baseName;
    const style = inspection.styleName || 'Regular';
    const isItalic = /italic|oblique/i.test(style);
    const weight = /bold/i.test(style) ? 700 : 400;

    // If user uploads an optical-size/variable Inter font (e.g. Inter24pt-Bold), substitute static Inter TTF
    if (
      isInterFamilyOrOptical(family) &&
      (inspection.isVariable || /24pt|18pt|28pt|variable/i.test(family + file.name))
    ) {
      const staticInter = await this.ensureBundledInterVariantBytes(
        weight >= 600,
        isItalic,
      );
      if (staticInter.bytes && staticInter.entry) {
        return staticInter.entry;
      }
    }

    const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const entry: FontEntry = {
      id,
      family,
      fullName: `${family}${style !== 'Regular' ? ` ${style}` : ''}`,
      style,
      weight,
      italic: isItalic,
      source: 'custom',
      embeddable: inspection.embeddable,
      embedWarning: inspection.warning,
      mimeType: file.name.toLowerCase().endsWith('.otf')
        ? 'font/otf'
        : 'font/ttf',
      postscriptName: inspection.postscriptName,
    };

    this.customBytes.set(id, bytes);
    await this.registerBrowserFontFace(entry, bytes);
    await saveCustomFont(entry, bytes);
    return entry;
  }

  async removeCustomFont(id: string): Promise<void> {
    this.customBytes.delete(id);
    await deleteCustomFont(id);
  }

  async registerBrowserFontFace(
    entry: FontEntry,
    bytes: Uint8Array,
  ): Promise<void> {
    const key = `${entry.family}::${entry.weight}::${entry.italic}`;
    if (this.loadedFaces.has(key) || typeof FontFace === 'undefined') return;
    try {
      const copy = new Uint8Array(bytes).buffer;
      const face = new FontFace(entry.family, copy, {
        weight: String(entry.weight || 400),
        style: entry.italic ? 'italic' : 'normal',
      });
      await face.load();
      document.fonts.add(face);
      this.loadedFaces.add(key);
    } catch {
      // FontFace load failed (rare malformed font)
    }
  }

  isLocalFontAccessSupported(): boolean {
    return typeof window !== 'undefined' && typeof window.queryLocalFonts === 'function';
  }

  async queryInstalledLocalFonts(): Promise<FontEntry[]> {
    if (!window.queryLocalFonts) {
      throw new Error(
        'Local Font Access API is not supported in this browser. Use Chromium-based desktop browsers (Chrome/Edge) or upload TTF/OTF fonts directly.',
      );
    }

    const handles = await window.queryLocalFonts();
    if (!handles || handles.length === 0) {
      throw new Error(
        'System font access was denied or no local fonts were returned. Allow font access in browser site settings or upload a TTF/OTF file.',
      );
    }

    const entries: FontEntry[] = [];
    const seen = new Set<string>();

    for (const handle of handles) {
      const id = `local_${handle.postscriptName || `${handle.family}_${handle.style}`}`;
      if (seen.has(id)) continue;
      seen.add(id);
      this.localHandles.set(id, handle);

      const styleLower = (handle.style || '').toLowerCase();
      const italic = styleLower.includes('italic') || styleLower.includes('oblique');
      let weight = 400;
      if (styleLower.includes('thin') || styleLower.includes('hairline')) weight = 100;
      else if (styleLower.includes('extralight')) weight = 200;
      else if (styleLower.includes('light')) weight = 300;
      else if (styleLower.includes('medium')) weight = 500;
      else if (styleLower.includes('semibold') || styleLower.includes('demi')) weight = 600;
      else if (styleLower.includes('extrabold') || styleLower.includes('heavy')) weight = 800;
      else if (styleLower.includes('black')) weight = 900;
      else if (styleLower.includes('bold')) weight = 700;

      entries.push({
        id,
        family: handle.family,
        fullName: handle.fullName || `${handle.family} ${handle.style}`.trim(),
        style: handle.style || 'Regular',
        weight,
        italic,
        source: 'local-api',
        embeddable: true,
        postscriptName: handle.postscriptName,
      });
    }

    return entries;
  }

  async resolveFontBytes(
    fontFamily: string,
    fontId: string | null,
    bold: boolean,
    italic: boolean,
    availableFonts: FontEntry[],
  ): Promise<{ bytes?: Uint8Array; entry?: FontEntry; warning?: string }> {
    // Always resolve Inter / Inter 24pt / Inter Variable to our verified static Inter TTFs
    if (isInterFamilyOrOptical(fontFamily)) {
      const staticInter = await this.ensureBundledInterVariantBytes(bold, italic);
      if (staticInter.bytes) {
        return { bytes: staticInter.bytes, entry: staticInter.entry };
      }
    }

    if (fontId && this.customBytes.has(fontId)) {
      const entry = availableFonts.find((f) => f.id === fontId);
      const bytes = this.customBytes.get(fontId)!;
      const inspection = inspectFontEmbedding(bytes);
      if (
        (entry && isInterFamilyOrOptical(entry.family)) ||
        (inspection.postscriptName &&
          isInterFamilyOrOptical(inspection.postscriptName))
      ) {
        const staticInter = await this.ensureBundledInterVariantBytes(bold, italic);
        if (staticInter.bytes) {
          return { bytes: staticInter.bytes, entry: staticInter.entry };
        }
      }
      if (entry && !entry.embeddable) {
        return { entry, warning: entry.embedWarning };
      }
      return { bytes, entry };
    }

    // Match custom font by family & style
    const customMatch = this.findBestVariant(
      availableFonts.filter((f) => f.source === 'custom'),
      fontFamily,
      bold,
      italic,
    );
    if (customMatch && this.customBytes.has(customMatch.id)) {
      const bytes = this.customBytes.get(customMatch.id)!;
      if (!customMatch.embeddable) {
        return { entry: customMatch, warning: customMatch.embedWarning };
      }
      return { bytes, entry: customMatch };
    }

    // Match local API font by family & style
    const localMatch =
      (fontId ? availableFonts.find((f) => f.id === fontId && f.source === 'local-api') : undefined) ||
      this.findBestVariant(
        availableFonts.filter((f) => f.source === 'local-api'),
        fontFamily,
        bold,
        italic,
      );

    if (localMatch) {
      let bytes = this.localBytesCache.get(localMatch.id);
      if (!bytes) {
        const handle = this.localHandles.get(localMatch.id);
        if (handle) {
          const blob = await handle.blob();
          bytes = new Uint8Array(await blob.arrayBuffer());
          this.localBytesCache.set(localMatch.id, bytes);
        }
      }
      if (bytes) {
        const inspection = inspectFontEmbedding(bytes);
        if (
          inspection.postscriptName &&
          isInterFamilyOrOptical(inspection.postscriptName)
        ) {
          const staticInter = await this.ensureBundledInterVariantBytes(
            bold,
            italic,
          );
          if (staticInter.bytes) {
            return { bytes: staticInter.bytes, entry: staticInter.entry };
          }
        }
        if (!inspection.embeddable) {
          return { entry: localMatch, warning: inspection.warning };
        }
        return { bytes, entry: localMatch, warning: inspection.warning };
      }
    }

    const sysMatch = availableFonts.find(
      (f) => f.family.toLowerCase() === fontFamily.toLowerCase(),
    );

    return {
      entry: sysMatch,
      warning: sysMatch?.embedWarning,
    };
  }

  async inspectLocalFontById(
    fontId: string,
  ): Promise<{ embeddable: boolean; warning?: string }> {
    let bytes = this.localBytesCache.get(fontId);
    if (!bytes) {
      const handle = this.localHandles.get(fontId);
      if (!handle) return { embeddable: true };
      const blob = await handle.blob();
      bytes = new Uint8Array(await blob.arrayBuffer());
      this.localBytesCache.set(fontId, bytes);
    }
    const inspection = inspectFontEmbedding(bytes);
    return {
      embeddable: inspection.embeddable,
      warning: inspection.warning,
    };
  }

  getAllLoadedCustomFontBytes(): Record<string, Uint8Array> {
    const out: Record<string, Uint8Array> = {};
    for (const [k, v] of this.customBytes.entries()) {
      out[k] = v;
    }
    return out;
  }

  private findBestVariant(
    candidates: FontEntry[],
    family: string,
    bold: boolean,
    italic: boolean,
  ): FontEntry | undefined {
    const sameFamily = candidates.filter(
      (c) => c.family.toLowerCase() === family.toLowerCase(),
    );
    if (sameFamily.length === 0) return undefined;

    const targetWeight = bold ? 700 : 400;
    const sorted = [...sameFamily].sort((a, b) => {
      const aItalicPenalty = a.italic === italic ? 0 : 1000;
      const bItalicPenalty = b.italic === italic ? 0 : 1000;
      const aWeightDiff = Math.abs((a.weight || 400) - targetWeight);
      const bWeightDiff = Math.abs((b.weight || 400) - targetWeight);
      return aItalicPenalty + aWeightDiff - (bItalicPenalty + bWeightDiff);
    });
    return sorted[0];
  }
}

export const fontRegistry = new FontRegistry();

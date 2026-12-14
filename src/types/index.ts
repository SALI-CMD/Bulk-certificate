export type ThemeMode = 'light' | 'dark';

export type TemplateMimeType = 'application/pdf' | 'image/png' | 'image/jpeg';

export type Orientation = 'landscape' | 'portrait';

export type TextAlign = 'left' | 'center' | 'right';
export type VerticalAlign = 'top' | 'middle' | 'bottom';

export type TextTransform =
  | 'none'
  | 'uppercase'
  | 'lowercase'
  | 'titlecase'
  | 'sentencecase';

export type TextLayerMode = 'static' | 'dynamic';

export interface TextLayer {
  id: string;
  name: string;
  mode: TextLayerMode;
  text: string;
  manualText?: string;
  csvColumn: string | null;
  fontFamily: string;
  fontId: string | null;
  fontSize: number;
  fontWeight: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
  opacity: number;
  letterSpacing: number;
  wordSpacing: number;
  lineHeight: number;
  textAlign: TextAlign;
  verticalAlign: VerticalAlign;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  textTransform: TextTransform;
  autoFit: boolean;
  minFontSize: number;
  locked: boolean;
  visible: boolean;
}

export interface CertificateTemplate {
  id: string;
  name: string;
  fileName: string;
  mimeType: TemplateMimeType;
  widthPt: number;
  heightPt: number;
  naturalWidth: number;
  naturalHeight: number;
  orientation: Orientation;
  isPlaceholder: boolean;
  createdAt: number;
  updatedAt: number;
  /** Stored separately in IndexedDB blob store; cached in memory as object/data URL or Uint8Array */
  layers: TextLayer[];
}

export interface TemplateAsset {
  templateId: string;
  bytes: Uint8Array;
  previewDataUrl?: string;
  thumbnailDataUrl?: string;
}

export interface CsvRow {
  id: string;
  selected: boolean;
  data: Record<string, string>;
}

export interface CsvDataset {
  fileName: string;
  headers: string[];
  rows: CsvRow[];
  importedAt: number;
}

export type FontSource = 'standard' | 'system' | 'local-api' | 'custom';

export interface FontEntry {
  id: string;
  family: string;
  fullName: string;
  style: string;
  weight: number;
  italic: boolean;
  source: FontSource;
  embeddable: boolean;
  embedWarning?: string;
  mimeType?: string;
  postscriptName?: string;
}

export type ExportQuality = 'high' | 'medium' | 'small';

export type ExportMode =
  | 'current'
  | 'selected'
  | 'all-zip'
  | 'all-combined';

export type FilenamePatternPreset =
  | '{Name}'
  | '{Name}_{Course}'
  | '{Name}_{Certificate ID}'
  | 'Certificate_{Name}'
  | 'custom';

export interface ExportSettings {
  quality: ExportQuality;
  filenamePreset: FilenamePatternPreset;
  customFilenamePattern: string;
}

export type RecipientOverridesMap = Record<
  string, // templateId
  Record<
    string, // recipientRowId
    Record<
      string, // layerId
      Partial<TextLayer>
    >
  >
>;

export interface ProjectData {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  activeTemplateId: string;
  templates: CertificateTemplate[];
  csv: CsvDataset;
  manualData?: Record<string, string>;
  recipientOverrides: RecipientOverridesMap;
  exportSettings: ExportSettings;
  showRulers: boolean;
  showGrid: boolean;
  gridSize: number;
  snapToCenter: boolean;
  snapToGuides: boolean;
}

export interface GenerationProgress {
  status: 'idle' | 'running' | 'completed' | 'cancelled' | 'error';
  mode: ExportMode;
  total: number;
  completed: number;
  failed: number;
  failedIndices: number[];
  failedErrors: Record<number, string>;
  currentLabel: string;
  downloadBlob?: Blob;
  downloadFilename?: string;
  estimatedBytes?: number;
}

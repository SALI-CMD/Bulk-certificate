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
  type PreparedBackgroundInput,
  runBulkExportCore,
} from '../utils/pdfRendererCore';

export interface WorkerStartMessage {
  type: 'start';
  mode: 'selected' | 'all-zip' | 'all-combined';
  template: CertificateTemplate;
  background: PreparedBackgroundInput;
  rows: CsvRow[];
  overrides: RecipientOverridesMap;
  availableFonts: FontEntry[];
  exportSettings: ExportSettings;
  onlyIndices?: number[];
  fontBytesByKey: Record<string, { bytes: Uint8Array; warning?: string; noSubsetting?: boolean }>;
}

export interface WorkerCancelMessage {
  type: 'cancel';
}

export type WorkerResponseMessage =
  | { type: 'progress'; progress: GenerationProgress }
  | {
      type: 'done';
      progress: GenerationProgress;
      outputBuffer?: ArrayBuffer;
      outputMimeType?: string;
      outputFilename?: string;
    }
  | { type: 'error'; message: string };

let aborted = false;

function fontKey(layer: TextLayer): string {
  return `${layer.fontId ?? 'none'}::${layer.fontFamily}::${layer.bold ? 1 : 0}::${layer.italic ? 1 : 0}`;
}

self.onmessage = async (event: MessageEvent<WorkerStartMessage | WorkerCancelMessage>) => {
  const msg = event.data;
  if (msg.type === 'cancel') {
    aborted = true;
    return;
  }

  if (msg.type === 'start') {
    aborted = false;
    try {
      const result = await runBulkExportCore({
        mode: msg.mode,
        template: msg.template,
        background: msg.background,
        rows: msg.rows,
        overrides: msg.overrides,
        availableFonts: msg.availableFonts,
        exportSettings: msg.exportSettings,
        onlyIndices: msg.onlyIndices,
        lookupFontBytes: async (layer) => {
          const entry = msg.fontBytesByKey[fontKey(layer)];
          if (!entry) return {};
          return entry;
        },
        onProgress: (progress) => {
          self.postMessage({ type: 'progress', progress } satisfies WorkerResponseMessage);
        },
        isAborted: () => aborted,
      });

      if (result.outputBytes) {
        const copy = new Uint8Array(result.outputBytes);
        const post = self.postMessage.bind(self) as (
          message: WorkerResponseMessage,
          transfer?: Transferable[],
        ) => void;
        post(
          {
            type: 'done',
            progress: result.progress,
            outputBuffer: copy.buffer,
            outputMimeType: result.outputMimeType,
            outputFilename: result.outputFilename,
          },
          [copy.buffer],
        );
      } else {
        self.postMessage({
          type: 'done',
          progress: result.progress,
        } satisfies WorkerResponseMessage);
      }
    } catch (err) {
      self.postMessage({
        type: 'error',
        message: err instanceof Error ? err.message : 'Worker export failed',
      } satisfies WorkerResponseMessage);
    }
  }
};

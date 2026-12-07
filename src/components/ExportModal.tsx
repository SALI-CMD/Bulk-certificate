import { useEffect, useMemo, useState } from 'react';
import type {
  CertificateTemplate,
  CsvRow,
  ExportMode,
  ExportQuality,
  ExportSettings,
  FilenamePatternPreset,
  FontEntry,
} from '../types';
import { buildCertificateFilename } from '../utils/filenameUtils';
import { estimateCertificateSizeBytes } from '../utils/pdfExporter';

interface ExportModalProps {
  open: boolean;
  template: CertificateTemplate;
  templateBytes: Uint8Array | undefined;
  rows: CsvRow[];
  activeRecipientIndex: number;
  exportSettings: ExportSettings;
  availableFonts: FontEntry[];
  onChangeExportSettings: (patch: Partial<ExportSettings>) => void;
  onStartExport: (mode: ExportMode) => void;
  onClose: () => void;
}

const PRESETS: Array<{ value: FilenamePatternPreset; label: string }> = [
  { value: '{Name}', label: '{Name}' },
  { value: '{Name}_{Course}', label: '{Name}_{Course}' },
  { value: '{Name}_{Certificate ID}', label: '{Name}_{Certificate ID}' },
  { value: 'Certificate_{Name}', label: 'Certificate_{Name}' },
  { value: 'custom', label: 'Custom pattern' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ExportModal({
  open,
  template,
  templateBytes,
  rows,
  activeRecipientIndex,
  exportSettings,
  availableFonts,
  onChangeExportSettings,
  onStartExport,
  onClose,
}: ExportModalProps) {
  const [estimatedSingleBytes, setEstimatedSingleBytes] = useState<number | null>(
    null,
  );

  useEffect(() => {
    if (!open || !templateBytes) return;
    let cancelled = false;
    estimateCertificateSizeBytes(
      template,
      templateBytes,
      exportSettings.quality,
    )
      .then((size) => {
        if (!cancelled) setEstimatedSingleBytes(size);
      })
      .catch(() => {
        if (!cancelled) setEstimatedSingleBytes(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, template, templateBytes, exportSettings.quality]);

  const selectedCount = useMemo(
    () => rows.filter((r) => r.selected).length,
    [rows],
  );

  const previewFilenames = useMemo(() => {
    const used = new Set<string>();
    return rows
      .slice(0, 3)
      .map((r, idx) => buildCertificateFilename(r.data, idx, exportSettings, used));
  }, [rows, exportSettings]);

  const fontWarnings = useMemo(() => {
    const warnings = new Set<string>();
    for (const layer of template.layers) {
      if (!layer.visible) continue;
      const entry =
        (layer.fontId
          ? availableFonts.find((f) => f.id === layer.fontId)
          : undefined) ||
        availableFonts.find(
          (f) => f.family.toLowerCase() === layer.fontFamily.toLowerCase(),
        );
      if (entry && (!entry.embeddable || entry.embedWarning)) {
        warnings.add(`${layer.fontFamily}: ${entry.embedWarning}`);
      }
    }
    return Array.from(warnings);
  }, [template.layers, availableFonts]);

  if (!open) return null;

  const currentRow = rows[activeRecipientIndex];
  const currentName =
    currentRow?.data['Name'] ||
    (currentRow ? Object.values(currentRow.data)[0] : '') ||
    `Recipient ${activeRecipientIndex + 1}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-xl flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-50">
              Export PDF Certificates
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Template: {template.name} ({Math.round(template.widthPt)} x{' '}
              {Math.round(template.heightPt)} pt)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 text-xs rounded border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900"
          >
            Close
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col gap-5 text-xs">
          {/* Quality Settings */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold uppercase tracking-wider text-[11px] text-neutral-600 dark:text-neutral-400">
                Export Quality
              </h3>
              {estimatedSingleBytes !== null && (
                <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                  Est. ~{formatBytes(estimatedSingleBytes)} / certificate (~
                  {formatBytes(estimatedSingleBytes * rows.length)} for{' '}
                  {rows.length})
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'high' as ExportQuality,
                    title: 'High Quality – Print Ready',
                    desc: '300 DPI target, preserves vector text & PDF backgrounds',
                  },
                  {
                    id: 'medium' as ExportQuality,
                    title: 'Medium Quality – Standard',
                    desc: '150 DPI target, balanced clarity and file size',
                  },
                  {
                    id: 'small' as ExportQuality,
                    title: 'Small Size – Compressed',
                    desc: '96 DPI target, optimized for email & messaging',
                  },
                ] as const
              ).map((q) => {
                const active = exportSettings.quality === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onChangeExportSettings({ quality: q.id })}
                    className={`p-2.5 text-left rounded-md border transition-colors ${
                      active
                        ? 'border-neutral-950 dark:border-white bg-neutral-50 dark:bg-neutral-900'
                        : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600'
                    }`}
                  >
                    <div className="font-semibold text-neutral-950 dark:text-neutral-50">
                      {q.title}
                    </div>
                    <div className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug">
                      {q.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* File Naming */}
          <section className="flex flex-col gap-2 border-t border-neutral-200 dark:border-neutral-800 pt-4">
            <h3 className="font-semibold uppercase tracking-wider text-[11px] text-neutral-600 dark:text-neutral-400">
              Automatic File Naming (Individual / ZIP)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-neutral-500">
                  Filename Pattern
                </span>
                <select
                  value={exportSettings.filenamePreset}
                  onChange={(e) =>
                    onChangeExportSettings({
                      filenamePreset: e.target.value as FilenamePatternPreset,
                    })
                  }
                  className="px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
                >
                  {PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              {exportSettings.filenamePreset === 'custom' && (
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-neutral-500">
                    Custom Pattern (use {'{Column}'})
                  </span>
                  <input
                    type="text"
                    value={exportSettings.customFilenamePattern}
                    onChange={(e) =>
                      onChangeExportSettings({
                        customFilenamePattern: e.target.value,
                      })
                    }
                    placeholder="{Name}_{Course}"
                    className="px-2.5 py-1.5 font-mono rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
                  />
                </label>
              )}
            </div>

            {previewFilenames.length > 0 && (
              <div className="p-2 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 font-mono text-[11px] text-neutral-600 dark:text-neutral-300">
                Preview: {previewFilenames.join(', ')}
              </div>
            )}
          </section>

          {fontWarnings.length > 0 && (
            <div className="p-2.5 rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-[11px] text-neutral-700 dark:text-neutral-300">
              <div className="font-semibold mb-1">Font Embedding Notice</div>
              <ul className="list-disc pl-4 space-y-0.5">
                {fontWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Export Modes */}
          <section className="flex flex-col gap-2 border-t border-neutral-200 dark:border-neutral-800 pt-4">
            <h3 className="font-semibold uppercase tracking-wider text-[11px] text-neutral-600 dark:text-neutral-400">
              Export Mode
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!currentRow}
                onClick={() => onStartExport('current')}
                className="p-3 text-left rounded-md border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-900 disabled:opacity-40"
              >
                <div className="font-semibold text-neutral-950 dark:text-neutral-50">
                  Generate Current Certificate
                </div>
                <div className="mt-1 text-[11px] text-neutral-500 truncate">
                  Single PDF for {currentName}
                </div>
              </button>

              <button
                type="button"
                disabled={selectedCount === 0}
                onClick={() => onStartExport('selected')}
                className="p-3 text-left rounded-md border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-900 disabled:opacity-40"
              >
                <div className="font-semibold text-neutral-950 dark:text-neutral-50">
                  Generate Selected Certificates
                </div>
                <div className="mt-1 text-[11px] text-neutral-500">
                  {selectedCount} selected recipient(s)
                </div>
              </button>

              <button
                type="button"
                disabled={rows.length === 0}
                onClick={() => onStartExport('all-zip')}
                className="p-3 text-left rounded-md bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 disabled:opacity-40"
              >
                <div className="font-semibold">
                  Generate All – Individual PDFs
                </div>
                <div className="mt-1 text-[11px] opacity-80">
                  Bulk_Certificates.zip ({rows.length} PDFs)
                </div>
              </button>

              <button
                type="button"
                disabled={rows.length === 0}
                onClick={() => onStartExport('all-combined')}
                className="p-3 text-left rounded-md bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 disabled:opacity-40"
              >
                <div className="font-semibold">
                  Generate All – Combined PDF
                </div>
                <div className="mt-1 text-[11px] opacity-80">
                  All_Certificates.pdf ({rows.length} pages)
                </div>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

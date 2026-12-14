import { useEffect, useState } from 'react';
import type { CertificateTemplate, ExportQuality } from '../types';
import { estimateCertificateSizeBytes } from '../utils/pdfExporter';

interface CurrentPdfModalProps {
  open: boolean;
  template: CertificateTemplate;
  templateBytes: Uint8Array | undefined;
  defaultFilename: string;
  quality: ExportQuality;
  onChangeQuality: (quality: ExportQuality) => void;
  onDownload: (filename: string, quality: ExportQuality) => Promise<void>;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CurrentPdfModal({
  open,
  template,
  templateBytes,
  defaultFilename,
  quality,
  onChangeQuality,
  onDownload,
  onClose,
}: CurrentPdfModalProps) {
  const [filename, setFilename] = useState(defaultFilename);
  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (open) {
      setFilename(defaultFilename);
    }
  }, [open, defaultFilename]);

  useEffect(() => {
    if (!open || !templateBytes) return;
    let cancelled = false;
    estimateCertificateSizeBytes(template, templateBytes, quality)
      .then((size) => {
        if (!cancelled) setEstimatedBytes(size);
      })
      .catch(() => {
        if (!cancelled) setEstimatedBytes(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, template, templateBytes, quality]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = filename.trim() || 'Certificate.pdf';
    const finalName = cleaned.toLowerCase().endsWith('.pdf')
      ? cleaned
      : `${cleaned}.pdf`;
    setDownloading(true);
    try {
      await onDownload(finalName, quality);
      onClose();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-lg rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-2xl flex flex-col max-h-[90vh]"
      >
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-50">
              Export Current Certificate PDF
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {template.name} ({Math.round(template.widthPt)} x{' '}
              {Math.round(template.heightPt)} pt)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900"
          >
            Close
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col gap-4 text-xs">
          <label className="flex flex-col gap-1.5">
            <span className="font-semibold uppercase tracking-wider text-[11px] text-neutral-600 dark:text-neutral-400">
              PDF Filename
            </span>
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="Certificate.pdf"
              className="w-full px-3 py-2 font-mono text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50"
              autoFocus
            />
          </label>

          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-[11px] text-neutral-600 dark:text-neutral-400">
                Export Quality
              </span>
              {estimatedBytes !== null && (
                <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                  Est. ~{formatBytes(estimatedBytes)}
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
                const active = quality === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onChangeQuality(q.id)}
                    className={`p-2.5 text-left rounded-lg border transition-colors ${
                      active
                        ? 'border-neutral-950 dark:border-white bg-neutral-50 dark:bg-neutral-900 ring-1 ring-neutral-950 dark:ring-white'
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
        </div>

        <div className="px-5 py-3.5 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end gap-2 bg-neutral-50/60 dark:bg-neutral-900/40 rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={downloading}
            className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 disabled:opacity-50"
          >
            {downloading ? 'Generating PDF...' : 'Download PDF'}
          </button>
        </div>
      </form>
    </div>
  );
}

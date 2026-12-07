import type { GenerationProgress } from '../types';
import { triggerBlobDownload } from '../utils/pdfExporter';

interface ProgressModalProps {
  progress: GenerationProgress | null;
  onCancel: () => void;
  onRetryFailed: () => void;
  onClose: () => void;
}

export function ProgressModal({
  progress,
  onCancel,
  onRetryFailed,
  onClose,
}: ProgressModalProps) {
  if (!progress || progress.status === 'idle') return null;

  const processed = progress.completed + progress.failed;
  const remaining = Math.max(0, progress.total - processed);
  const percent =
    progress.total > 0 ? Math.round((processed / progress.total) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-xl p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-50">
            {progress.status === 'running'
              ? 'Generating Certificates'
              : progress.status === 'completed'
                ? 'Generation Complete'
                : progress.status === 'cancelled'
                  ? 'Generation Cancelled'
                  : 'Generation Error'}
          </h2>
          {progress.status !== 'running' && (
            <button
              type="button"
              onClick={onClose}
              className="px-2 py-0.5 text-xs rounded border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900"
            >
              Close
            </button>
          )}
        </div>

        <div className="w-full h-2.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
          <div
            className="h-full bg-neutral-950 dark:bg-white transition-all duration-150"
            style={{ width: `${percent}%` }}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="p-2 rounded border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] text-neutral-500">Total</div>
            <div className="text-sm font-mono font-semibold">
              {progress.total}
            </div>
          </div>
          <div className="p-2 rounded border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] text-neutral-500">Completed</div>
            <div className="text-sm font-mono font-semibold">
              {progress.completed}
            </div>
          </div>
          <div className="p-2 rounded border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] text-neutral-500">Remaining</div>
            <div className="text-sm font-mono font-semibold">{remaining}</div>
          </div>
          <div className="p-2 rounded border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] text-neutral-500">Failed</div>
            <div className="text-sm font-mono font-semibold">
              {progress.failed}
            </div>
          </div>
        </div>

        <div className="text-xs text-neutral-600 dark:text-neutral-400 truncate font-mono">
          {progress.currentLabel}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          {progress.status === 'running' && (
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1.5 text-xs font-medium rounded border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900"
            >
              Cancel Generation
            </button>
          )}

          {progress.status !== 'running' && progress.failed > 0 && (
            <button
              type="button"
              onClick={onRetryFailed}
              className="px-3 py-1.5 text-xs font-medium rounded border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900"
            >
              Retry Failed ({progress.failed})
            </button>
          )}

          {progress.downloadBlob && progress.downloadFilename && (
            <button
              type="button"
              onClick={() =>
                triggerBlobDownload(
                  progress.downloadBlob!,
                  progress.downloadFilename!,
                )
              }
              className="px-3 py-1.5 text-xs font-medium rounded bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              Download {progress.downloadFilename}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

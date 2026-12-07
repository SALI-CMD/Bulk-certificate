import type { CsvRow } from '../types';

interface BottomBarProps {
  rows: CsvRow[];
  activeRecipientIndex: number;
  zoom: number;
  fitMode: boolean;
  showRulers: boolean;
  showGrid: boolean;
  snapToCenter: boolean;
  onPrevRecipient: () => void;
  onNextRecipient: () => void;
  onSelectRecipientIndex: (index: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onSetZoom100: () => void;
  onFitToScreen: () => void;
  onToggleFullscreen: () => void;
  onToggleRulers: () => void;
  onToggleGrid: () => void;
  onToggleSnapToCenter: () => void;
}

export function BottomBar({
  rows,
  activeRecipientIndex,
  zoom,
  fitMode,
  showRulers,
  showGrid,
  snapToCenter,
  onPrevRecipient,
  onNextRecipient,
  onSelectRecipientIndex,
  onZoomIn,
  onZoomOut,
  onSetZoom100,
  onFitToScreen,
  onToggleFullscreen,
  onToggleRulers,
  onToggleGrid,
  onToggleSnapToCenter,
}: BottomBarProps) {
  const total = rows.length;

  return (
    <footer className="min-h-12 py-2 lg:py-0 lg:h-12 shrink-0 border-t border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-3 sm:px-4 flex flex-wrap items-center justify-between gap-2 text-xs z-20">
      {/* Recipient Navigation */}
      <div className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial bg-neutral-50 dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-lg p-1">
        <button
          type="button"
          disabled={total === 0 || activeRecipientIndex <= 0}
          onClick={onPrevRecipient}
          className="px-2 sm:px-2.5 py-1 rounded-md bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:pointer-events-none font-medium shrink-0"
        >
          Prev
        </button>

        <select
          value={total > 0 ? activeRecipientIndex : ''}
          disabled={total === 0}
          onChange={(e) => onSelectRecipientIndex(Number(e.target.value))}
          className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs flex-1 min-w-0 sm:max-w-[220px]"
          aria-label="Preview recipient"
        >
          {total === 0 ? (
            <option value="">No CSV recipients</option>
          ) : (
            rows.map((row, idx) => {
              const label =
                row.data['Name'] ||
                Object.values(row.data).find((v) => v.trim().length > 0) ||
                `Recipient ${idx + 1}`;
              return (
                <option key={row.id} value={idx}>
                  {idx + 1}/{total} — {label}
                </option>
              );
            })
          )}
        </select>

        <button
          type="button"
          disabled={total === 0 || activeRecipientIndex >= total - 1}
          onClick={onNextRecipient}
          className="px-2 sm:px-2.5 py-1 rounded-md bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:pointer-events-none font-medium shrink-0"
        >
          Next
        </button>
      </div>

      {/* Workspace Toggles */}
      <div className="flex items-center gap-1 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-lg p-1">
        <button
          type="button"
          onClick={onToggleRulers}
          className={`px-2 sm:px-2.5 py-1 rounded-md text-[11px] font-medium ${
            showRulers
              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
              : 'text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-950'
          }`}
        >
          Rulers
        </button>
        <button
          type="button"
          onClick={onToggleGrid}
          className={`px-2 sm:px-2.5 py-1 rounded-md text-[11px] font-medium ${
            showGrid
              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
              : 'text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-950'
          }`}
        >
          Grid
        </button>
        <button
          type="button"
          onClick={onToggleSnapToCenter}
          className={`px-2 sm:px-2.5 py-1 rounded-md text-[11px] font-medium ${
            snapToCenter
              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
              : 'text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-950'
          }`}
        >
          Snap
        </button>
      </div>

      {/* Zoom Controls */}
      <div className="flex items-center gap-1 shrink-0 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-lg p-1">
        <button
          type="button"
          onClick={onZoomOut}
          className="px-2 py-1 rounded-md bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          -
        </button>
        <span className="w-10 text-center font-mono text-[11px] font-medium">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={onZoomIn}
          className="px-2 py-1 rounded-md bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          +
        </button>
        <button
          type="button"
          onClick={onSetZoom100}
          className="hidden sm:inline-block px-2 py-1 rounded-md hover:bg-white dark:hover:bg-neutral-950 text-neutral-700 dark:text-neutral-300"
        >
          100%
        </button>
        <button
          type="button"
          onClick={onFitToScreen}
          className={`px-2 py-1 rounded-md font-medium ${
            fitMode
              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
              : 'hover:bg-white dark:hover:bg-neutral-950 text-neutral-700 dark:text-neutral-300'
          }`}
        >
          Fit
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          className="px-2 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 font-medium"
        >
          Full
        </button>
      </div>
    </footer>
  );
}

import type { TextLayer } from '../types';

interface LayersTabProps {
  layers: TextLayer[];
  selectedLayerId: string | null;
  csvHeaders: string[];
  recipientOverrideLayerIds: Set<string>;
  onSelectLayer: (id: string) => void;
  onAddStaticLayer: () => void;
  onAddDynamicLayer: (columnName: string) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onMoveLayerOrder: (id: string, direction: 'up' | 'down') => void;
}

export function LayersTab({
  layers,
  selectedLayerId,
  csvHeaders,
  recipientOverrideLayerIds,
  onSelectLayer,
  onAddStaticLayer,
  onAddDynamicLayer,
  onToggleVisibility,
  onToggleLock,
  onDuplicateLayer,
  onDeleteLayer,
  onMoveLayerOrder,
}: LayersTabProps) {
  return (
    <div className="flex flex-col gap-3 p-3.5">
      <div className="p-3 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm flex flex-col gap-2">
        <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
          Add Text Layer
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onAddStaticLayer}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-50 dark:hover:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
          >
            + Static Text
          </button>
          <button
            type="button"
            onClick={() => onAddDynamicLayer(csvHeaders[0] || 'Name')}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 shadow-sm"
          >
            + Dynamic Field
          </button>
        </div>

        {csvHeaders.length > 0 && (
          <div className="pt-1">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-1.5">
              Quick Insert CSV Field
            </div>
            <div className="flex flex-wrap gap-1">
              {csvHeaders.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => onAddDynamicLayer(col)}
                  className="px-2 py-0.5 text-[11px] font-mono rounded-md border border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600 bg-neutral-50 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200"
                >
                  + {`{{${col}}}`}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 px-0.5">
          Active Layers ({layers.length})
        </div>

        {[...layers].reverse().map((layer, revIdx) => {
          const actualIdx = layers.length - 1 - revIdx;
          const isSelected = layer.id === selectedLayerId;
          const hasOverride = recipientOverrideLayerIds.has(layer.id);

          return (
            <div
              key={layer.id}
              className={`rounded-xl border transition-all shadow-sm ${
                isSelected
                  ? 'border-neutral-950 dark:border-neutral-100 ring-1 ring-neutral-950 dark:ring-neutral-100 bg-white dark:bg-neutral-900'
                  : 'border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:border-neutral-300 dark:hover:border-neutral-700'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectLayer(layer.id)}
                className="w-full text-left p-3 block"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-semibold truncate ${
                      layer.visible
                        ? 'text-neutral-950 dark:text-neutral-50'
                        : 'text-neutral-400 dark:text-neutral-600 line-through'
                    }`}
                  >
                    {layer.name}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {hasOverride && (
                      <span className="px-1.5 py-0.5 text-[9px] font-mono rounded bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950">
                        Override
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 text-[10px] rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300">
                      {layer.mode === 'dynamic' ? 'Dynamic' : 'Static'}
                    </span>
                  </div>
                </div>

                <div className="mt-1 text-[11px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
                  {layer.text}
                </div>
              </button>

              <div className="px-3 py-2 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 rounded-b-xl flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => onToggleVisibility(layer.id)}
                  className="px-1.5 py-0.5 text-[10px] rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
                >
                  {layer.visible ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleLock(layer.id)}
                  className="px-1.5 py-0.5 text-[10px] rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
                >
                  {layer.locked ? 'Unlock' : 'Lock'}
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateLayer(layer.id)}
                  className="px-1.5 py-0.5 text-[10px] rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  disabled={actualIdx === layers.length - 1}
                  onClick={() => onMoveLayerOrder(layer.id, 'up')}
                  className="px-1.5 py-0.5 text-[10px] rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 text-neutral-700 dark:text-neutral-300"
                >
                  Up
                </button>
                <button
                  type="button"
                  disabled={actualIdx === 0}
                  onClick={() => onMoveLayerOrder(layer.id, 'down')}
                  className="px-1.5 py-0.5 text-[10px] rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 text-neutral-700 dark:text-neutral-300"
                >
                  Down
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteLayer(layer.id)}
                  className="px-1.5 py-0.5 text-[10px] rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 ml-auto"
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}

        {layers.length === 0 && (
          <div className="p-5 text-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-300 dark:border-neutral-800 rounded-xl bg-white dark:bg-neutral-950">
            No text layers yet. Add a static text or dynamic CSV field above.
          </div>
        )}
      </div>
    </div>
  );
}

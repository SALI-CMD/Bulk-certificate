import { useMemo, useState } from 'react';
import type { CsvDataset } from '../types';
import { analyzeCsvDataset, exportCsvText } from '../utils/csvUtils';
import { triggerBlobDownload } from '../utils/pdfExporter';

interface CsvTableModalProps {
  open: boolean;
  csv: CsvDataset;
  activeRecipientIndex: number;
  onClose: () => void;
  onUpdateCell: (rowId: string, column: string, value: string) => void;
  onToggleRowSelection: (rowId: string) => void;
  onToggleAllSelection: (selected: boolean) => void;
  onAddRow: () => void;
  onDeleteRow: (rowId: string) => void;
  onClearAllCsv: () => void;
  onAddColumn: (name: string) => void;
  onPreviewRow: (index: number) => void;
}

export function CsvTableModal({
  open,
  csv,
  activeRecipientIndex,
  onClose,
  onUpdateCell,
  onToggleRowSelection,
  onToggleAllSelection,
  onAddRow,
  onDeleteRow,
  onClearAllCsv,
  onAddColumn,
  onPreviewRow,
}: CsvTableModalProps) {
  const [search, setSearch] = useState('');
  const [newColName, setNewColName] = useState('');

  const diagnostics = useMemo(() => analyzeCsvDataset(csv), [csv]);
  const missingSet = useMemo(() => {
    const set = new Set<string>();
    for (const m of diagnostics.missingCells) {
      set.add(`${m.rowId}::${m.column}`);
    }
    return set;
  }, [diagnostics.missingCells]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return csv.rows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row }) => {
        if (!q) return true;
        return csv.headers.some((h) =>
          (row.data[h] ?? '').toLowerCase().includes(q),
        );
      });
  }, [csv.rows, csv.headers, search]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-6xl rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-2xl flex flex-col max-h-[90vh]">
        <div className="px-4 sm:px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-50">
              Recipient Data Editor — {csv.fileName}
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              {csv.rows.length} recipients ·{' '}
              {csv.rows.filter((r) => r.selected).length} selected ·{' '}
              {diagnostics.missingCells.length} missing cell(s) ·{' '}
              {diagnostics.duplicateRows.length} duplicate row(s)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={csv.rows.length === 0 && csv.headers.length === 0}
              onClick={onClearAllCsv}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-900 dark:border-neutral-200 bg-neutral-900 text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-300 disabled:opacity-40"
            >
              Delete All CSV
            </button>
            <button
              type="button"
              disabled={csv.rows.length === 0}
              onClick={() => {
                const text = exportCsvText(csv);
                triggerBlobDownload(
                  new Blob([text], { type: 'text/csv;charset=utf-8;' }),
                  csv.fileName || 'recipients.csv',
                );
              }}
              className="px-3 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-40"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-neutral-950 text-white dark:bg-white dark:text-neutral-950"
            >
              Done
            </button>
          </div>
        </div>

        <div className="p-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search all columns..."
              className="w-full sm:w-64 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
            />
            <button
              type="button"
              onClick={() => onToggleAllSelection(true)}
              className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={() => onToggleAllSelection(false)}
              className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900"
            >
              Deselect All
            </button>
            <button
              type="button"
              onClick={onAddRow}
              className="px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900 font-medium"
            >
              + Add Row
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="New column name..."
              className="w-44 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
            />
            <button
              type="button"
              onClick={() => {
                const trimmed = newColName.trim();
                if (trimmed) {
                  onAddColumn(trimmed);
                  setNewColName('');
                }
              }}
              className="px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900"
            >
              + Add Column
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-neutral-100 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 z-10">
              <tr>
                <th className="p-2.5 w-8">Sel</th>
                <th className="p-2.5 w-10">#</th>
                {csv.headers.map((h) => (
                  <th key={h} className="p-2.5 font-semibold whitespace-nowrap">
                    {h}
                  </th>
                ))}
                <th className="p-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {filtered.map(({ row, idx }) => {
                const isCurrent = idx === activeRecipientIndex;
                return (
                  <tr
                    key={row.id}
                    className={
                      isCurrent
                        ? 'bg-neutral-100 dark:bg-neutral-900'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/50'
                    }
                  >
                    <td className="p-2.5">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={() => onToggleRowSelection(row.id)}
                        className="accent-neutral-950 dark:accent-white"
                      />
                    </td>
                    <td className="p-2.5 font-mono text-neutral-500">
                      {idx + 1}
                    </td>
                    {csv.headers.map((h) => {
                      const isMissing = missingSet.has(`${row.id}::${h}`);
                      return (
                        <td key={h} className="p-1.5 min-w-[140px]">
                          <input
                            type="text"
                            value={row.data[h] ?? ''}
                            onChange={(e) =>
                              onUpdateCell(row.id, h, e.target.value)
                            }
                            placeholder={isMissing ? 'Missing value' : ''}
                            className={`w-full px-2.5 py-1.5 rounded-md border bg-transparent ${
                              isMissing
                                ? 'border-neutral-500 dark:border-neutral-400 bg-neutral-100/70 dark:bg-neutral-900'
                                : 'border-neutral-200 dark:border-neutral-800'
                            }`}
                          />
                        </td>
                      );
                    })}
                    <td className="p-2.5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onPreviewRow(idx);
                          onClose();
                        }}
                        className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-200 dark:hover:bg-neutral-800"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRow(row.id)}
                        className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-200 dark:hover:bg-neutral-800"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={Math.max(3, csv.headers.length + 3)}
                    className="p-8 text-center text-neutral-500 dark:text-neutral-400"
                  >
                    No CSV recipient data present. Upload a CSV file or add rows.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

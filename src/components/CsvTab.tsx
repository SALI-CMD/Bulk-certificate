import { useMemo, useRef, useState } from 'react';
import type { CsvDataset } from '../types';
import {
  analyzeCsvDataset,
  parseCsvFile,
  SAMPLE_CSV_CONTENT,
} from '../utils/csvUtils';
import { triggerBlobDownload } from '../utils/pdfExporter';

interface CsvTabProps {
  csv: CsvDataset;
  activeRecipientIndex: number;
  onImportCsv: (dataset: CsvDataset) => void;
  onUpdateCell: (rowId: string, column: string, value: string) => void;
  onToggleRowSelection: (rowId: string) => void;
  onToggleAllSelection: (selected: boolean) => void;
  onAddRow: () => void;
  onDeleteRow: (rowId: string) => void;
  onClearAllCsv: () => void;
  onPreviewRow: (index: number) => void;
  onOpenExpandedTable: () => void;
}

export function CsvTab({
  csv,
  activeRecipientIndex,
  onImportCsv,
  onUpdateCell,
  onToggleRowSelection,
  onToggleAllSelection,
  onAddRow,
  onDeleteRow,
  onClearAllCsv,
  onPreviewRow,
  onOpenExpandedTable,
}: CsvTabProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'issues'>('all');
  const [error, setError] = useState<string | null>(null);

  const diagnostics = useMemo(() => analyzeCsvDataset(csv), [csv]);

  const missingSet = useMemo(() => {
    const set = new Set<string>();
    for (const m of diagnostics.missingCells) {
      set.add(`${m.rowId}::${m.column}`);
    }
    return set;
  }, [diagnostics.missingCells]);

  const issueRowIndices = useMemo(() => {
    const set = new Set<number>(diagnostics.duplicateRows);
    for (const m of diagnostics.missingCells) {
      set.add(m.rowIndex);
    }
    for (const d of diagnostics.duplicateFieldValues) {
      for (const idx of d.rowIndices) {
        set.add(idx);
      }
    }
    return set;
  }, [diagnostics]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return csv.rows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row, idx }) => {
        if (filterMode === 'issues' && !issueRowIndices.has(idx)) {
          return false;
        }
        if (!q) return true;
        return csv.headers.some((h) =>
          (row.data[h] ?? '').toLowerCase().includes(q),
        );
      });
  }, [csv.rows, csv.headers, search, filterMode, issueRowIndices]);

  const selectedCount = useMemo(
    () => csv.rows.filter((r) => r.selected).length,
    [csv.rows],
  );

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const parsed = await parseCsvFile(file);
      if (parsed.headers.length === 0) {
        setError('No column headings detected in CSV file.');
        return;
      }
      onImportCsv(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse CSV');
    }
  };

  const handleDownloadSample = () => {
    const blob = new Blob(['\uFEFF' + SAMPLE_CSV_CONTENT], {
      type: 'text/csv;charset=utf-8;',
    });
    triggerBlobDownload(blob, 'sample_recipients.csv');
  };

  return (
    <div className="flex flex-col gap-3 p-3.5">
      {/* Upload Card */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
        className={`rounded-xl border border-dashed p-3.5 text-center transition-colors shadow-sm ${
          dragging
            ? 'border-neutral-950 dark:border-white bg-neutral-100 dark:bg-neutral-900'
            : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950'
        }`}
      >
        <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
          Drop UTF-8 CSV file here
        </p>
        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
          Source: {csv.fileName}
        </p>
        <div className="mt-2.5 flex items-center justify-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 shadow-sm"
          >
            Upload CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadSample}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200"
          >
            Sample CSV
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleFile(file);
          }}
        />
      </div>

      {error && (
        <div className="p-2.5 text-xs rounded-lg border border-neutral-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100">
          {error}
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="p-2.5 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Total Recipients
          </div>
          <div className="text-base font-semibold font-mono text-neutral-950 dark:text-neutral-50 mt-0.5">
            {csv.rows.length}
          </div>
        </div>
        <div className="p-2.5 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Selected for Export
          </div>
          <div className="text-base font-semibold font-mono text-neutral-950 dark:text-neutral-50 mt-0.5">
            {selectedCount}
          </div>
        </div>
      </div>

      {/* Headings */}
      {csv.headers.length > 0 && (
        <div className="p-2.5 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm">
          <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">
            Mapped Columns ({csv.headers.length})
          </div>
          <div className="flex flex-wrap gap-1">
            {csv.headers.map((h) => (
              <span
                key={h}
                className="px-2 py-0.5 text-[10px] font-mono rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300"
              >
                {`{{${h}}}`}
              </span>
            ))}
          </div>
        </div>
      )}

      {(diagnostics.missingCells.length > 0 ||
        diagnostics.duplicateRows.length > 0 ||
        diagnostics.duplicateFieldValues.length > 0) && (
        <div className="p-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-[11px] flex flex-col gap-1 shadow-sm">
          <div className="font-semibold text-neutral-900 dark:text-neutral-100">
            Data Validation Notice
          </div>
          {diagnostics.missingCells.length > 0 && (
            <div className="text-neutral-700 dark:text-neutral-300">
              Missing values: {diagnostics.missingCells.length} cell(s)
            </div>
          )}
          {diagnostics.duplicateRows.length > 0 && (
            <div className="text-neutral-700 dark:text-neutral-300">
              Exact duplicate rows: {diagnostics.duplicateRows.length}
            </div>
          )}
          {diagnostics.duplicateFieldValues.length > 0 && (
            <div className="text-neutral-700 dark:text-neutral-300">
              Duplicate values:{' '}
              {diagnostics.duplicateFieldValues
                .slice(0, 3)
                .map((d) => `${d.column}="${d.value}"`)
                .join(', ')}
              {diagnostics.duplicateFieldValues.length > 3 ? '...' : ''}
            </div>
          )}
          <button
            type="button"
            onClick={() =>
              setFilterMode((prev) => (prev === 'all' ? 'issues' : 'all'))
            }
            className="self-start mt-1 px-2 py-0.5 text-[10px] font-medium rounded-md border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
          >
            {filterMode === 'issues' ? 'Show All Rows' : 'Filter Issues Only'}
          </button>
        </div>
      )}

      {/* Search & Expand */}
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search recipients..."
          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50 placeholder:text-neutral-400"
        />
        <button
          type="button"
          onClick={onOpenExpandedTable}
          className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200 shrink-0"
        >
          Full Table
        </button>
      </div>

      {/* Row Toolbar including One-Button Delete All CSV */}
      <div className="flex items-center justify-between gap-1.5 flex-wrap text-[11px]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={csv.rows.length === 0}
            onClick={() => onToggleAllSelection(true)}
            className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-40 text-neutral-700 dark:text-neutral-300"
          >
            Select All
          </button>
          <button
            type="button"
            disabled={csv.rows.length === 0}
            onClick={() => onToggleAllSelection(false)}
            className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-40 text-neutral-700 dark:text-neutral-300"
          >
            Deselect
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onAddRow}
            className="px-2 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-900 dark:text-neutral-100 font-medium"
          >
            + Row
          </button>
          <button
            type="button"
            disabled={csv.rows.length === 0 && csv.headers.length === 0}
            onClick={onClearAllCsv}
            className="px-2.5 py-1 rounded-md border border-neutral-900 dark:border-neutral-200 bg-neutral-900 text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-300 disabled:opacity-35 disabled:pointer-events-none font-medium"
            title="Clear all CSV rows and columns"
          >
            Delete All CSV
          </button>
        </div>
      </div>

      {/* Data Table */}
      <div className="border border-neutral-200/90 dark:border-neutral-800 rounded-xl overflow-x-auto max-h-[340px] overflow-y-auto bg-white dark:bg-neutral-950 shadow-sm">
        <table className="w-full text-left border-collapse text-[11px]">
          <thead className="sticky top-0 bg-neutral-100/95 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 z-10">
            <tr>
              <th className="p-2 w-6"></th>
              <th className="p-2 font-medium text-neutral-500 dark:text-neutral-400">
                #
              </th>
              {csv.headers.slice(0, 3).map((h) => (
                <th
                  key={h}
                  className="p-2 font-semibold text-neutral-700 dark:text-neutral-300 whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
              <th className="p-2 font-medium text-neutral-500 dark:text-neutral-400 text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
            {filteredRows.map(({ row, idx }) => {
              const isCurrent = idx === activeRecipientIndex;
              const hasIssue = issueRowIndices.has(idx);
              return (
                <tr
                  key={row.id}
                  className={
                    isCurrent
                      ? 'bg-neutral-100 dark:bg-neutral-900'
                      : 'bg-white dark:bg-neutral-950 hover:bg-neutral-50 dark:hover:bg-neutral-900/50'
                  }
                >
                  <td className="p-1.5 align-middle">
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={() => onToggleRowSelection(row.id)}
                      aria-label={`Select row ${idx + 1}`}
                      className="accent-neutral-950 dark:accent-white"
                    />
                  </td>
                  <td className="p-1.5 font-mono text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                    {idx + 1}
                    {hasIssue ? '*' : ''}
                  </td>
                  {csv.headers.slice(0, 3).map((h) => {
                    const isMissing = missingSet.has(`${row.id}::${h}`);
                    return (
                      <td key={h} className="p-1 min-w-[84px]">
                        <input
                          type="text"
                          value={row.data[h] ?? ''}
                          onChange={(e) =>
                            onUpdateCell(row.id, h, e.target.value)
                          }
                          placeholder={isMissing ? 'Missing' : ''}
                          className={`w-full px-1.5 py-1 text-[11px] rounded border bg-transparent text-neutral-900 dark:text-neutral-100 ${
                            isMissing
                              ? 'border-neutral-500 dark:border-neutral-400 bg-neutral-100/70 dark:bg-neutral-900'
                              : 'border-transparent hover:border-neutral-300 dark:hover:border-neutral-700 focus:border-neutral-900 dark:focus:border-neutral-200'
                          }`}
                        />
                      </td>
                    );
                  })}
                  <td className="p-1.5 text-right whitespace-nowrap space-x-1">
                    <button
                      type="button"
                      onClick={() => onPreviewRow(idx)}
                      className="px-1.5 py-0.5 text-[10px] rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRow(row.id)}
                      className="px-1.5 py-0.5 text-[10px] rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
                    >
                      Del
                    </button>
                  </td>
                </tr>
              );
            })}
            {filteredRows.length === 0 && (
              <tr>
                <td
                  colSpan={Math.max(4, csv.headers.slice(0, 3).length + 3)}
                  className="p-5 text-center text-neutral-500 dark:text-neutral-400"
                >
                  {csv.rows.length === 0
                    ? 'No CSV data loaded. Upload a CSV file or click + Row.'
                    : 'No recipients match your search.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

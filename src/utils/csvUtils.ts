import Papa from 'papaparse';
import type { CsvDataset, CsvRow } from '../types';

export interface CsvDiagnostics {
  missingCells: Array<{ rowIndex: number; rowId: string; column: string }>;
  duplicateRows: number[];
  duplicateFieldValues: Array<{
    column: string;
    value: string;
    rowIndices: number[];
  }>;
}

export const SAMPLE_CSV_CONTENT = [
  'Name,Course,Date,Certificate ID',
  'Muhammed Ashad,Full Stack Web Engineering,2026-12-01,CERT-2026-001',
  'Fathima Naheeda,UI/UX Design Systems,2026-12-01,CERT-2026-002',
  'Mohammed Ali,Applied Machine Learning,2026-12-01,CERT-2026-003',
  'José García-López,Cloud Architecture Fundamentals,2026-12-01,CERT-2026-004',
  'Amina Al-Mansoor,Product Management Intensive,2026-12-01,CERT-2026-005',
].join('\n');

export function createSampleDataset(): CsvDataset {
  return parseCsvText(SAMPLE_CSV_CONTENT, 'sample_recipients.csv');
}

export function parseCsvText(text: string, fileName: string): CsvDataset {
  const cleanedText = text.replace(/^\uFEFF/, '');
  const parsed = Papa.parse<Record<string, string>>(cleanedText, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
  });

  const headers = (parsed.meta.fields ?? [])
    .map((h) => h.trim())
    .filter((h, idx, arr) => h.length > 0 && arr.indexOf(h) === idx);

  const rows: CsvRow[] = (parsed.data ?? []).map((rawRow, idx) => {
    const data: Record<string, string> = {};
    for (const h of headers) {
      data[h] = rawRow?.[h] !== undefined && rawRow?.[h] !== null ? String(rawRow[h]) : '';
    }
    return {
      id: `row_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
      selected: true,
      data,
    };
  });

  return {
    fileName,
    headers,
    rows,
    importedAt: Date.now(),
  };
}

export async function parseCsvFile(file: File): Promise<CsvDataset> {
  const buffer = await file.arrayBuffer();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const text = decoder.decode(buffer);
  return parseCsvText(text, file.name);
}

export function exportCsvText(dataset: CsvDataset): string {
  const rows = dataset.rows.map((r) => {
    const obj: Record<string, string> = {};
    for (const h of dataset.headers) {
      obj[h] = r.data[h] ?? '';
    }
    return obj;
  });
  return '\uFEFF' + Papa.unparse(rows, { columns: dataset.headers });
}

export function analyzeCsvDataset(dataset: CsvDataset): CsvDiagnostics {
  const missingCells: CsvDiagnostics['missingCells'] = [];
  const rowSignatures = new Map<string, number[]>();
  const columnValueMap = new Map<string, Map<string, number[]>>();

  for (const h of dataset.headers) {
    columnValueMap.set(h, new Map());
  }

  dataset.rows.forEach((row, rowIndex) => {
    const sigParts: string[] = [];
    for (const h of dataset.headers) {
      const val = (row.data[h] ?? '').trim();
      if (!val) {
        missingCells.push({ rowIndex, rowId: row.id, column: h });
      } else {
        const colMap = columnValueMap.get(h)!;
        const normalized = val.toLowerCase();
        const existing = colMap.get(normalized);
        if (existing) {
          existing.push(rowIndex);
        } else {
          colMap.set(normalized, [rowIndex]);
        }
      }
      sigParts.push(`${h}=${val.toLowerCase()}`);
    }

    const sig = sigParts.join('|');
    const existingSig = rowSignatures.get(sig);
    if (existingSig) {
      existingSig.push(rowIndex);
    } else {
      rowSignatures.set(sig, [rowIndex]);
    }
  });

  const duplicateRowsSet = new Set<number>();
  for (const indices of rowSignatures.values()) {
    if (indices.length > 1) {
      indices.forEach((i) => duplicateRowsSet.add(i));
    }
  }

  const duplicateFieldValues: CsvDiagnostics['duplicateFieldValues'] = [];
  const keyColumns = dataset.headers.filter((h) => {
    const lower = h.toLowerCase();
    return (
      lower === 'name' ||
      lower.includes('id') ||
      lower.includes('email') ||
      lower.includes('code')
    );
  });

  for (const col of keyColumns) {
    const colMap = columnValueMap.get(col);
    if (!colMap) continue;
    for (const [val, indices] of colMap.entries()) {
      if (indices.length > 1) {
        const originalDisplay =
          dataset.rows[indices[0]]?.data[col]?.trim() ?? val;
        duplicateFieldValues.push({
          column: col,
          value: originalDisplay,
          rowIndices: indices,
        });
      }
    }
  }

  return {
    missingCells,
    duplicateRows: Array.from(duplicateRowsSet).sort((a, b) => a - b),
    duplicateFieldValues,
  };
}

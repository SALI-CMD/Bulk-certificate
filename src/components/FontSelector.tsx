import React, { useMemo, useRef, useState } from 'react';
import type { FontEntry } from '../types';

interface FontSelectorProps {
  selectedFamily: string;
  selectedFontId: string | null;
  fonts: FontEntry[];
  localFontsLoaded: boolean;
  localFontsSupported: boolean;
  onSelectFont: (family: string, fontId: string | null) => void;
  onRequestLocalFonts: () => Promise<void>;
  onUploadFontFile: (file: File) => Promise<void>;
  onDeleteCustomFont: (id: string) => Promise<void>;
}

export function FontSelector({
  selectedFamily,
  selectedFontId,
  fonts,
  localFontsLoaded,
  localFontsSupported,
  onSelectFont,
  onRequestLocalFonts,
  onUploadFontFile,
  onDeleteCustomFont,
}: FontSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uniqueFamilies = useMemo(() => {
    const byFamily = new Map<string, FontEntry>();
    for (const f of fonts) {
      const key = f.family.toLowerCase();
      const existing = byFamily.get(key);
      if (!existing) {
        byFamily.set(key, f);
      } else {
        // Prefer custom > local-api > system
        const rank = (s: FontEntry['source']) =>
          s === 'custom' ? 3 : s === 'local-api' ? 2 : 1;
        if (rank(f.source) > rank(existing.source)) {
          byFamily.set(key, f);
        }
      }
    }
    return Array.from(byFamily.values()).sort((a, b) =>
      a.family.localeCompare(b.family),
    );
  }, [fonts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return uniqueFamilies;
    return uniqueFamilies.filter((f) => f.family.toLowerCase().includes(q));
  }, [uniqueFamilies, query]);

  const currentEntry = useMemo(() => {
    if (selectedFontId) {
      const byId = fonts.find((f) => f.id === selectedFontId);
      if (byId) return byId;
    }
    return uniqueFamilies.find(
      (f) => f.family.toLowerCase() === selectedFamily.toLowerCase(),
    );
  }, [fonts, uniqueFamilies, selectedFamily, selectedFontId]);

  const handleLocalFonts = async () => {
    setError(null);
    setBusy(true);
    try {
      await onRequestLocalFonts();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to access system fonts',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      await onUploadFontFile(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Font upload failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5 relative">
      <div className="flex items-center justify-between gap-1">
        <label className="text-[11px] text-neutral-600 dark:text-neutral-400">
          Font Family
        </label>
        <div className="flex items-center gap-1">
          {localFontsSupported && !localFontsLoaded && (
            <button
              type="button"
              disabled={busy}
              onClick={handleLocalFonts}
              className="px-1.5 py-0.5 text-[10px] rounded border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
            >
              System Fonts
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="px-1.5 py-0.5 text-[10px] rounded border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
          >
            + Upload TTF/OTF
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".ttf,.otf"
        className="hidden"
        onChange={handleUpload}
      />

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-2.5 py-1.5 text-left text-xs rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:border-neutral-400 dark:hover:border-neutral-600 flex items-center justify-between gap-2"
      >
        <span
          className="truncate text-neutral-950 dark:text-neutral-50"
          style={{ fontFamily: `"${selectedFamily}", sans-serif` }}
        >
          {selectedFamily}
        </span>
        <span className="text-[10px] text-neutral-400 shrink-0">
          {open ? 'Close' : 'Select'}
        </span>
      </button>

      {open && (
        <div className="border border-neutral-300 dark:border-neutral-700 rounded-md bg-white dark:bg-neutral-950 shadow-lg z-30 flex flex-col max-h-60">
          <div className="p-1.5 border-b border-neutral-200 dark:border-neutral-800">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search fonts..."
              className="w-full px-2 py-1 text-xs rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-neutral-950 dark:text-neutral-50"
              autoFocus
            />
          </div>

          <div className="overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-900">
            {filtered.map((entry) => {
              const active =
                entry.family.toLowerCase() === selectedFamily.toLowerCase();
              return (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between px-2.5 py-1.5 text-xs ${
                    active
                      ? 'bg-neutral-100 dark:bg-neutral-900 font-semibold'
                      : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFont(
                        entry.family,
                        entry.source === 'custom' || entry.source === 'local-api'
                          ? entry.id
                          : null,
                      );
                      setOpen(false);
                    }}
                    className="flex-1 text-left truncate text-neutral-900 dark:text-neutral-100"
                    style={{ fontFamily: `"${entry.family}", sans-serif` }}
                  >
                    {entry.family}
                  </button>
                  <div className="flex items-center gap-1 shrink-0 ml-2">
                    <span className="text-[9px] font-mono px-1 py-0.5 rounded border border-neutral-200 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400">
                      {entry.source === 'custom'
                        ? 'TTF/OTF'
                        : entry.source === 'local-api'
                          ? 'Local'
                          : 'System'}
                    </span>
                    {entry.source === 'custom' && (
                      <button
                        type="button"
                        onClick={() => void onDeleteCustomFont(entry.id)}
                        className="text-[10px] px-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100"
                      >
                        Del
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="p-3 text-center text-[11px] text-neutral-500">
                No fonts match "{query}".
              </div>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="p-2 text-[11px] rounded-lg border border-neutral-400 dark:border-neutral-600 bg-neutral-100 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200">
          {error}
        </div>
      )}

      {localFontsSupported &&
        !localFontsLoaded &&
        currentEntry?.source === 'system' &&
        !['helvetica', 'times new roman', 'courier'].includes(
          selectedFamily.toLowerCase(),
        ) && (
          <button
            type="button"
            disabled={busy}
            onClick={handleLocalFonts}
            className="w-full p-2 text-left text-[11px] leading-snug rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
          >
            <span className="font-medium text-neutral-900 dark:text-neutral-100">
              {busy ? 'Loading system fonts...' : 'Embed exact system font in PDF'}
            </span>
            <span className="block text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              Click to grant browser Local Font Access for {selectedFamily}, or upload a TTF/OTF file.
            </span>
          </button>
        )}

      {currentEntry && (!currentEntry.embeddable || currentEntry.embedWarning) && (
        <div className="p-2 text-[10px] leading-snug rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300">
          {currentEntry.embedWarning}
        </div>
      )}
    </div>
  );
}

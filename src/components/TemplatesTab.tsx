import React, { useRef, useState } from 'react';
import type { CertificateTemplate } from '../types';

interface TemplatesTabProps {
  templates: CertificateTemplate[];
  activeTemplateId: string;
  thumbnails: Record<string, string>;
  onSelectTemplate: (id: string) => void;
  onUploadNewTemplate: (file: File) => Promise<void>;
  onReplaceTemplate: (id: string, file: File) => Promise<void>;
  onRenameTemplate: (id: string, newName: string) => void;
  onDeleteTemplate: (id: string) => void;
}

export function TemplatesTab({
  templates,
  activeTemplateId,
  thumbnails,
  onSelectTemplate,
  onUploadNewTemplate,
  onReplaceTemplate,
  onRenameTemplate,
  onDeleteTemplate,
}: TemplatesTabProps) {
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      await onUploadNewTemplate(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load template');
    } finally {
      setBusy(false);
    }
  };

  const handleReplaceChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = replacingId;
    setReplacingId(null);
    if (!file || !targetId) return;
    setError(null);
    setBusy(true);
    try {
      await onReplaceTemplate(targetId, file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to replace template');
    } finally {
      setBusy(false);
    }
  };

  const startRename = (tpl: CertificateTemplate) => {
    setRenamingId(tpl.id);
    setRenameValue(tpl.name);
  };

  const commitRename = (id: string) => {
    const trimmed = renameValue.trim();
    if (trimmed) {
      onRenameTemplate(id, trimmed);
    }
    setRenamingId(null);
  };

  return (
    <div className="flex flex-col gap-3 p-3.5">
      <div className="p-3 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold text-neutral-950 dark:text-neutral-50">
            Certificate Templates
          </h2>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
            PDF, PNG, or JPG · Saved per template
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => uploadInputRef.current?.click()}
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 disabled:opacity-50 shrink-0 shadow-sm"
        >
          {busy ? 'Loading...' : '+ Upload'}
        </button>
      </div>

      <input
        ref={uploadInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
        className="hidden"
        onChange={handleUploadChange}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
        className="hidden"
        onChange={handleReplaceChange}
      />

      {error && (
        <div className="p-2.5 text-xs rounded-lg border border-neutral-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-3">
        {templates.map((tpl) => {
          const isActive = tpl.id === activeTemplateId;
          const thumb = thumbnails[tpl.id];
          const formatLabel =
            tpl.mimeType === 'application/pdf'
              ? 'PDF'
              : tpl.mimeType === 'image/png'
                ? 'PNG'
                : 'JPG';

          return (
            <div
              key={tpl.id}
              className={`rounded-xl border transition-all shadow-sm ${
                isActive
                  ? 'border-neutral-950 dark:border-neutral-100 ring-1 ring-neutral-950 dark:ring-neutral-100 bg-white dark:bg-neutral-900'
                  : 'border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:border-neutral-300 dark:hover:border-neutral-700'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectTemplate(tpl.id)}
                className="w-full text-left p-3 block"
              >
                <div className="w-full h-32 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-100/80 dark:bg-neutral-900 flex items-center justify-center overflow-hidden mb-2.5 p-2">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={tpl.name}
                      className="max-w-full max-h-full object-contain shadow-sm rounded-sm"
                    />
                  ) : (
                    <span className="text-[11px] text-neutral-400">
                      Preview unavailable
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-950 dark:text-neutral-50 truncate">
                    {tpl.name}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {isActive && (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-neutral-950 text-white dark:bg-white dark:text-neutral-950">
                        Active
                      </span>
                    )}
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300">
                      {formatLabel}
                    </span>
                  </div>
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                  <span className="font-mono">
                    {Math.round(tpl.widthPt)} x {Math.round(tpl.heightPt)} pt
                  </span>
                  <span className="capitalize">
                    {tpl.orientation} · {tpl.layers.length} layers
                  </span>
                </div>
              </button>

              {renamingId === tpl.id ? (
                <div className="px-3 pb-3 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename(tpl.id);
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    className="flex-1 min-w-0 px-2.5 py-1 text-xs rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => commitRename(tpl.id)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-neutral-950 text-white dark:bg-white dark:text-neutral-950"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div className="px-3 py-2 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center gap-1.5 flex-wrap bg-neutral-50/60 dark:bg-neutral-900/40 rounded-b-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setReplacingId(tpl.id);
                      replaceInputRef.current?.click();
                    }}
                    className="px-2 py-1 text-[11px] rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={() => startRename(tpl)}
                    className="px-2 py-1 text-[11px] rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    disabled={templates.length <= 1}
                    onClick={() => onDeleteTemplate(tpl.id)}
                    className="px-2 py-1 text-[11px] rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:pointer-events-none text-neutral-700 dark:text-neutral-300 ml-auto"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

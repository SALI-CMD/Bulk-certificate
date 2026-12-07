import React, { useRef, useState } from 'react';
import type { ProjectData } from '../types';

interface ProjectModalProps {
  open: boolean;
  currentProject: ProjectData;
  projects: ProjectData[];
  onClose: () => void;
  onCreateNewProject: (name: string) => Promise<void>;
  onSaveCurrentProject: () => Promise<void>;
  onRenameProject: (id: string, name: string) => Promise<void>;
  onDuplicateProject: (id: string) => Promise<void>;
  onOpenProject: (id: string) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onExportProjectJson: () => void;
  onImportProjectJson: (file: File) => Promise<void>;
  onResetEntireProject: () => Promise<void>;
}

export function ProjectModal({
  open,
  currentProject,
  projects,
  onClose,
  onCreateNewProject,
  onSaveCurrentProject,
  onRenameProject,
  onDuplicateProject,
  onOpenProject,
  onDeleteProject,
  onExportProjectJson,
  onImportProjectJson,
  onResetEntireProject,
}: ProjectModalProps) {
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newName.trim() || `Certificate Project ${projects.length + 1}`;
    setNewName('');
    await onCreateNewProject(title);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-xl flex flex-col max-h-[88vh]">
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-50">
            Projects &amp; Local Storage
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 text-xs rounded border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900"
          >
            Close
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col gap-4 text-xs">
          {/* Create New Project */}
          <form onSubmit={handleCreate} className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New project name..."
              className="flex-1 px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
            />
            <button
              type="submit"
              className="px-3 py-1.5 font-medium rounded bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              Create Project
            </button>
          </form>

          {/* Current Project Actions */}
          <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => void onSaveCurrentProject()}
              className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900"
            >
              Save Current
            </button>
            <button
              type="button"
              onClick={onExportProjectJson}
              className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900"
            >
              Export Settings JSON
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900"
            >
              Import Settings JSON
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setError(null);
                try {
                  await onImportProjectJson(file);
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : 'Invalid project file',
                  );
                }
              }}
            />

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900 ml-auto"
              >
                Reset Project
              </button>
            ) : (
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={async () => {
                    setConfirmReset(false);
                    await onResetEntireProject();
                  }}
                  className="px-2.5 py-1 rounded bg-neutral-950 text-white dark:bg-white dark:text-neutral-950"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="p-2 rounded border border-neutral-400 bg-neutral-100 dark:bg-neutral-900">
              {error}
            </div>
          )}

          {/* Saved Projects List */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-2">
              Saved Projects ({projects.length})
            </h3>
            <div className="flex flex-col gap-2">
              {projects.map((p) => {
                const isCurrent = p.id === currentProject.id;
                return (
                  <div
                    key={p.id}
                    className={`p-3 rounded-md border ${
                      isCurrent
                        ? 'border-neutral-950 dark:border-white bg-neutral-50 dark:bg-neutral-900'
                        : 'border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      {renamingId === p.id ? (
                        <div className="flex-1 flex gap-1.5">
                          <input
                            type="text"
                            value={renameText}
                            onChange={(e) => setRenameText(e.target.value)}
                            className="flex-1 px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              if (renameText.trim()) {
                                await onRenameProject(p.id, renameText.trim());
                              }
                              setRenamingId(null);
                            }}
                            className="px-2 py-0.5 rounded bg-neutral-950 text-white dark:bg-white dark:text-neutral-950"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <div className="min-w-0">
                          <div className="font-semibold truncate">
                            {p.name} {isCurrent ? '(Active)' : ''}
                          </div>
                          <div className="text-[11px] text-neutral-500">
                            {p.templates.length} templates · {p.csv.rows.length}{' '}
                            recipients · Updated{' '}
                            {new Date(p.updatedAt).toLocaleString()}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-2 pt-2 border-t border-neutral-200/70 dark:border-neutral-800 flex items-center gap-1.5">
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onOpenProject(p.id);
                            onClose();
                          }}
                          className="px-2.5 py-0.5 rounded bg-neutral-950 text-white dark:bg-white dark:text-neutral-950"
                        >
                          Open
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(p.id);
                          setRenameText(p.name);
                        }}
                        className="px-2 py-0.5 rounded border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDuplicateProject(p.id)}
                        className="px-2 py-0.5 rounded border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        disabled={projects.length <= 1}
                        onClick={() => void onDeleteProject(p.id)}
                        className="px-2 py-0.5 rounded border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 ml-auto"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

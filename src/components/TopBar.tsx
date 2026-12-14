import type { ThemeMode } from '../types';

interface TopBarProps {
  projectName: string;
  saveStatus: 'saved' | 'saving';
  theme: ThemeMode;
  canUndo: boolean;
  canRedo: boolean;
  hasTemplate: boolean;
  hasRecipients: boolean;
  selectedCount: number;
  onToggleTheme: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenProjects: () => void;
  onSaveProject: () => void;
  onExportCurrent: () => void;
  onOpenExportModal: () => void;
}

export function TopBar({
  projectName,
  saveStatus,
  theme,
  canUndo,
  canRedo,
  hasTemplate,
  hasRecipients,
  selectedCount,
  onToggleTheme,
  onUndo,
  onRedo,
  onOpenProjects,
  onSaveProject,
  onExportCurrent,
  onOpenExportModal,
}: TopBarProps) {
  return (
    <header className="min-h-14 py-2 lg:py-0 lg:h-14 shrink-0 border-b border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-3 sm:px-4 flex flex-wrap items-center justify-between gap-2 sm:gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] z-20">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-wrap">
        <div className="flex flex-col">
          <span className="text-xs sm:text-sm font-semibold tracking-tight text-neutral-950 dark:text-neutral-50 whitespace-nowrap leading-tight">
            Bulk Certificate Generator
          </span>
          <span className="hidden sm:block text-[11px] text-neutral-500 dark:text-neutral-400 leading-tight">
            Local Certificate Studio
          </span>
        </div>

        <div className="hidden sm:block h-5 w-px bg-neutral-200 dark:bg-neutral-800 mx-1" />

        <div className="flex items-center gap-1 min-w-0 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-1">
          <button
            type="button"
            onClick={onOpenProjects}
            className="px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium rounded-md bg-white dark:bg-neutral-950 border border-neutral-200/80 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 text-neutral-900 dark:text-neutral-100 truncate max-w-[130px] sm:max-w-[190px] shadow-sm"
            title="Switch or manage projects"
          >
            {projectName}
          </button>
          <button
            type="button"
            onClick={onSaveProject}
            className="px-2 py-1 text-[11px] sm:text-xs font-medium rounded-md hover:bg-neutral-200/60 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
          >
            Save
          </button>
          <span className="hidden md:inline px-2 text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
            {saveStatus === 'saving' ? 'Saving...' : 'Saved'}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
        <div className="flex items-center gap-1 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-1">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium rounded-md hover:bg-white dark:hover:bg-neutral-950 disabled:opacity-35 disabled:pointer-events-none text-neutral-800 dark:text-neutral-200"
            title="Undo (Ctrl+Z)"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium rounded-md hover:bg-white dark:hover:bg-neutral-950 disabled:opacity-35 disabled:pointer-events-none text-neutral-800 dark:text-neutral-200"
            title="Redo (Ctrl+Y)"
          >
            Redo
          </button>
        </div>

        <button
          type="button"
          onClick={onExportCurrent}
          disabled={!hasTemplate}
          className="px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-50 dark:hover:bg-neutral-900 disabled:opacity-40 disabled:pointer-events-none text-neutral-900 dark:text-neutral-100 shadow-sm"
        >
          Current PDF
        </button>

        <button
          type="button"
          onClick={onOpenExportModal}
          disabled={!hasTemplate || !hasRecipients || selectedCount === 0}
          className="px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 disabled:opacity-40 disabled:pointer-events-none shadow-sm"
        >
          Bulk Export ({selectedCount})
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
        >
          {theme === 'light' ? 'Dark' : 'Light'}
        </button>
      </div>
    </header>
  );
}

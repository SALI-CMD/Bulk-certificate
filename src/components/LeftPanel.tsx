import type { CertificateTemplate, CsvDataset, TextLayer } from '../types';
import { TemplatesTab } from './TemplatesTab';
import { CsvTab } from './CsvTab';
import { LayersTab } from './LayersTab';

export type LeftPanelTab = 'templates' | 'csv' | 'layers';

interface LeftPanelProps {
  className?: string;
  activeTab: LeftPanelTab;
  onChangeTab: (tab: LeftPanelTab) => void;
  templates: CertificateTemplate[];
  activeTemplateId: string;
  thumbnails: Record<string, string>;
  onSelectTemplate: (id: string) => void;
  onUploadNewTemplate: (file: File) => Promise<void>;
  onReplaceTemplate: (id: string, file: File) => Promise<void>;
  onRenameTemplate: (id: string, newName: string) => void;
  onDeleteTemplate: (id: string) => void;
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
  layers: TextLayer[];
  selectedLayerId: string | null;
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

export function LeftPanel(props: LeftPanelProps) {
  const { activeTab, onChangeTab } = props;

  const tabs: Array<{ id: LeftPanelTab; label: string }> = [
    { id: 'templates', label: '1. Templates' },
    { id: 'csv', label: `2. CSV (${props.csv.rows.length})` },
    { id: 'layers', label: `3. Layers (${props.layers.length})` },
  ];

  return (
    <aside
      className={
        props.className ??
        'w-full lg:w-[320px] xl:w-[336px] shrink-0 lg:border-r border-neutral-200/90 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950 flex flex-col min-h-0'
      }
    >
      <div className="p-2 border-b border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800">
          {tabs.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`py-1.5 px-1 text-[11px] font-medium rounded-md transition-all ${
                  active
                    ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white shadow-sm border border-neutral-200/80 dark:border-neutral-700'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-100 border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto min-h-0">
        {activeTab === 'templates' && (
          <TemplatesTab
            templates={props.templates}
            activeTemplateId={props.activeTemplateId}
            thumbnails={props.thumbnails}
            onSelectTemplate={props.onSelectTemplate}
            onUploadNewTemplate={props.onUploadNewTemplate}
            onReplaceTemplate={props.onReplaceTemplate}
            onRenameTemplate={props.onRenameTemplate}
            onDeleteTemplate={props.onDeleteTemplate}
          />
        )}

        {activeTab === 'csv' && (
          <CsvTab
            csv={props.csv}
            activeRecipientIndex={props.activeRecipientIndex}
            onImportCsv={props.onImportCsv}
            onUpdateCell={props.onUpdateCell}
            onToggleRowSelection={props.onToggleRowSelection}
            onToggleAllSelection={props.onToggleAllSelection}
            onAddRow={props.onAddRow}
            onDeleteRow={props.onDeleteRow}
            onClearAllCsv={props.onClearAllCsv}
            onPreviewRow={props.onPreviewRow}
            onOpenExpandedTable={props.onOpenExpandedTable}
          />
        )}

        {activeTab === 'layers' && (
          <LayersTab
            layers={props.layers}
            selectedLayerId={props.selectedLayerId}
            csvHeaders={props.csv.headers}
            recipientOverrideLayerIds={props.recipientOverrideLayerIds}
            onSelectLayer={props.onSelectLayer}
            onAddStaticLayer={props.onAddStaticLayer}
            onAddDynamicLayer={props.onAddDynamicLayer}
            onToggleVisibility={props.onToggleVisibility}
            onToggleLock={props.onToggleLock}
            onDuplicateLayer={props.onDuplicateLayer}
            onDeleteLayer={props.onDeleteLayer}
            onMoveLayerOrder={props.onMoveLayerOrder}
          />
        )}
      </div>
    </aside>
  );
}

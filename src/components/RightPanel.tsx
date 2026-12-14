import type {
  CertificateTemplate,
  FontEntry,
  TextAlign,
  TextLayer,
  TextTransform,
  VerticalAlign,
} from '../types';
import { hexToRgb, resolveRowValue, rgbToHex } from '../utils/textUtils';
import { FontSelector } from './FontSelector';

interface RightPanelProps {
  className?: string;
  template: CertificateTemplate;
  layer: TextLayer | null;
  csvHeaders: string[];
  hasRecipient: boolean;
  recipientLabel: string;
  manualData?: Record<string, string>;
  editScope: 'template' | 'recipient';
  hasRecipientOverrideForLayer: boolean;
  fonts: FontEntry[];
  localFontsLoaded: boolean;
  localFontsSupported: boolean;
  showRulers: boolean;
  showGrid: boolean;
  gridSize: number;
  snapToCenter: boolean;
  snapToGuides: boolean;
  onChangeEditScope: (scope: 'template' | 'recipient') => void;
  onResetRecipientOverride: (layerId: string) => void;
  onUpdateLayer: (layerId: string, patch: Partial<TextLayer>) => void;
  onUpdateManualLayerValue: (layerId: string, value: string) => void;
  onResetLayerPosition: (layerId: string) => void;
  onCenterLayer: (layerId: string, axis: 'x' | 'y') => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onRequestLocalFonts: () => Promise<void>;
  onUploadFontFile: (file: File) => Promise<void>;
  onDeleteCustomFont: (id: string) => Promise<void>;
  onToggleRulers: () => void;
  onToggleGrid: () => void;
  onChangeGridSize: (size: number) => void;
  onToggleSnapToCenter: () => void;
  onToggleSnapToGuides: () => void;
  onAddStaticLayer: () => void;
  onAddDynamicLayer: (columnName: string) => void;
}

const FONT_WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900];

export function RightPanel({
  className,
  template,
  layer,
  csvHeaders,
  hasRecipient,
  recipientLabel,
  manualData,
  editScope,
  hasRecipientOverrideForLayer,
  fonts,
  localFontsLoaded,
  localFontsSupported,
  showRulers,
  showGrid,
  gridSize,
  snapToCenter,
  snapToGuides,
  onChangeEditScope,
  onResetRecipientOverride,
  onUpdateLayer,
  onUpdateManualLayerValue,
  onResetLayerPosition,
  onCenterLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onRequestLocalFonts,
  onUploadFontFile,
  onDeleteCustomFont,
  onToggleRulers,
  onToggleGrid,
  onChangeGridSize,
  onToggleSnapToCenter,
  onToggleSnapToGuides,
  onAddStaticLayer,
  onAddDynamicLayer,
}: RightPanelProps) {
  if (!layer) {
    return (
      <aside
        className={
          className ??
          'w-full lg:w-[320px] xl:w-[336px] shrink-0 lg:border-l border-neutral-200/90 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950 p-3.5 overflow-y-auto flex flex-col gap-3'
        }
      >
        {!hasRecipient && template.layers.some((l) => l.mode === 'dynamic') && (
          <div className="p-3.5 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm">
            <h2 className="text-xs font-semibold text-neutral-950 dark:text-neutral-50">
              Manual Certificate Details
            </h2>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 mb-3">
              Enter details below or double-click any text directly on the
              canvas.
            </p>
            <div className="flex flex-col gap-2.5">
              {template.layers
                .filter((l) => l.mode === 'dynamic' && l.visible)
                .map((dynLayer) => {
                  const currentManualVal =
                    dynLayer.manualText !== undefined
                      ? dynLayer.manualText
                      : dynLayer.csvColumn
                        ? resolveRowValue(manualData, dynLayer.csvColumn)
                        : '';
                  return (
                    <label key={dynLayer.id} className="flex flex-col gap-1">
                      <span className="text-[11px] text-neutral-600 dark:text-neutral-400">
                        {dynLayer.name}
                      </span>
                      <input
                        type="text"
                        value={currentManualVal}
                        onChange={(e) =>
                          onUpdateManualLayerValue(dynLayer.id, e.target.value)
                        }
                        placeholder={`Enter ${dynLayer.name.toLowerCase()}...`}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50"
                      />
                    </label>
                  );
                })}
            </div>
          </div>
        )}

        <div className="p-3.5 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm">
          <h2 className="text-xs font-semibold text-neutral-950 dark:text-neutral-50">
            Canvas &amp; Template Overview
          </h2>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 mb-3">
            Click any text field on the certificate to edit typography, color,
            or placement.
          </p>
          <div className="p-2.5 rounded-lg border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900 text-xs flex flex-col gap-1.5">
            <div className="flex justify-between">
              <span className="text-neutral-500">Template</span>
              <span className="font-medium truncate max-w-[160px]">
                {template.name}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Dimensions</span>
              <span className="font-mono">
                {Math.round(template.widthPt)} x {Math.round(template.heightPt)} pt
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Orientation</span>
              <span className="capitalize">{template.orientation}</span>
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm">
          <h3 className="text-xs font-semibold text-neutral-950 dark:text-neutral-50 mb-2.5">
            Workspace Guides
          </h3>
          <div className="flex flex-col gap-2.5 text-xs">
            <label className="flex items-center justify-between">
              <span>Show Rulers</span>
              <input
                type="checkbox"
                checked={showRulers}
                onChange={onToggleRulers}
                className="accent-neutral-950 dark:accent-white"
              />
            </label>
            <label className="flex items-center justify-between">
              <span>Show Grid</span>
              <input
                type="checkbox"
                checked={showGrid}
                onChange={onToggleGrid}
                className="accent-neutral-950 dark:accent-white"
              />
            </label>
            {showGrid && (
              <label className="flex items-center justify-between">
                <span>Grid Spacing (pt)</span>
                <input
                  type="number"
                  min={8}
                  max={200}
                  value={gridSize}
                  onChange={(e) =>
                    onChangeGridSize(Math.max(8, Number(e.target.value) || 24))
                  }
                  className="w-20 px-2 py-1 text-right font-mono rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
                />
              </label>
            )}
            <label className="flex items-center justify-between">
              <span>Center Snapping</span>
              <input
                type="checkbox"
                checked={snapToCenter}
                onChange={onToggleSnapToCenter}
                className="accent-neutral-950 dark:accent-white"
              />
            </label>
            <label className="flex items-center justify-between">
              <span>Alignment Guides</span>
              <input
                type="checkbox"
                checked={snapToGuides}
                onChange={onToggleSnapToGuides}
                className="accent-neutral-950 dark:accent-white"
              />
            </label>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm">
          <div className="text-xs font-semibold text-neutral-950 dark:text-neutral-50 mb-2">
            Quick Add Text
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onAddStaticLayer}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900"
            >
              + Static Text
            </button>
            <button
              type="button"
              onClick={() => onAddDynamicLayer(csvHeaders[0] || 'Name')}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-neutral-950 text-white dark:bg-white dark:text-neutral-950"
            >
              + Dynamic Field
            </button>
          </div>
        </div>
      </aside>
    );
  }

  const rgb = hexToRgb(layer.color);

  const updateField = (patch: Partial<TextLayer>) => {
    onUpdateLayer(layer.id, patch);
  };

  const numInput = (
    label: string,
    value: number,
    onChange: (n: number) => void,
    opts?: { min?: number; max?: number; step?: number },
  ) => (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
        {label}
      </span>
      <input
        type="number"
        value={Number.isFinite(value) ? Number(value.toFixed(2)) : 0}
        min={opts?.min}
        max={opts?.max}
        step={opts?.step ?? 1}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) onChange(parsed);
        }}
        className="w-full px-2 py-1.5 text-xs font-mono rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50"
      />
    </label>
  );

  const insertPlaceholder = (col: string) => {
    const token = `{{${col}}}`;
    const nextText =
      layer.mode === 'dynamic' && !layer.text.includes('{{')
        ? token
        : `${layer.text}${layer.text && !layer.text.endsWith(' ') ? ' ' : ''}${token}`;
    updateField({
      mode: 'dynamic',
      csvColumn: layer.csvColumn ?? col,
      text: nextText,
    });
  };

  return (
    <aside
      className={
        className ??
        'w-full lg:w-[320px] xl:w-[336px] shrink-0 lg:border-l border-neutral-200/90 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950 overflow-y-auto p-3.5 flex flex-col gap-3'
      }
    >
      {/* Scope Switcher */}
      {hasRecipient && (
        <div className="p-3 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5">
            Edit Scope
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => onChangeEditScope('template')}
              className={`px-2 py-1 text-[11px] rounded-md ${
                editScope === 'template'
                  ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-950 dark:text-white font-semibold'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              All Recipients
            </button>
            <button
              type="button"
              onClick={() => onChangeEditScope('recipient')}
              className={`px-2 py-1 text-[11px] rounded-md ${
                editScope === 'recipient'
                  ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-950 dark:text-white font-semibold'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              This Recipient Only
            </button>
          </div>
          {editScope === 'recipient' && (
            <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-neutral-600 dark:text-neutral-400">
              <span className="truncate">Editing: {recipientLabel}</span>
              {hasRecipientOverrideForLayer && (
                <button
                  type="button"
                  onClick={() => onResetRecipientOverride(layer.id)}
                  className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-900 dark:text-neutral-100 shrink-0"
                >
                  Reset Override
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Layer Header & Quick Actions */}
      <div className="p-3 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <input
            type="text"
            value={layer.name}
            onChange={(e) => updateField({ name: e.target.value })}
            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50"
          />
          <button
            type="button"
            onClick={() => updateField({ locked: !layer.locked })}
            className="px-2.5 py-1.5 text-[11px] rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            {layer.locked ? 'Unlock' : 'Lock'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => updateField({ visible: !layer.visible })}
            className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900"
          >
            {layer.visible ? 'Hide' : 'Show'}
          </button>
          <button
            type="button"
            onClick={() => onDuplicateLayer(layer.id)}
            className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900"
          >
            Duplicate
          </button>
          <button
            type="button"
            onClick={() => onDeleteLayer(layer.id)}
            className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900"
          >
            Delete
          </button>
        </div>
      </div>

      {/* Text Content & Mapping */}
      <section className="p-3 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm flex flex-col gap-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
          Content &amp; CSV Mapping
        </h3>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
          <button
            type="button"
            onClick={() => updateField({ mode: 'static' })}
            className={`py-1 text-xs rounded-md ${
              layer.mode === 'static'
                ? 'bg-white text-neutral-950 shadow-sm font-medium dark:bg-neutral-950 dark:text-white'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            Static Text
          </button>
          <button
            type="button"
            onClick={() => updateField({ mode: 'dynamic' })}
            className={`py-1 text-xs rounded-md ${
              layer.mode === 'dynamic'
                ? 'bg-white text-neutral-950 shadow-sm font-medium dark:bg-neutral-950 dark:text-white'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            Dynamic Field
          </button>
        </div>

        {!hasRecipient && layer.mode === 'dynamic' && (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
              Manual Value (No CSV)
            </span>
            <input
              type="text"
              value={
                layer.manualText !== undefined
                  ? layer.manualText
                  : layer.csvColumn
                    ? resolveRowValue(manualData, layer.csvColumn)
                    : ''
              }
              onChange={(e) =>
                onUpdateManualLayerValue(layer.id, e.target.value)
              }
              placeholder={`Enter ${layer.name.toLowerCase()}...`}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50"
            />
          </label>
        )}

        {layer.mode === 'dynamic' && (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Map CSV Column
            </span>
            <select
              value={layer.csvColumn ?? ''}
              onChange={(e) => {
                const col = e.target.value || null;
                updateField({
                  csvColumn: col,
                  text: col ? `{{${col}}}` : layer.text,
                });
              }}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50"
            >
              <option value="">Custom placeholder expression</option>
              {csvHeaders.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Text Content
          </span>
          <textarea
            rows={2}
            value={layer.text}
            onChange={(e) => updateField({ text: e.target.value })}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50 resize-y"
          />
        </label>

        {csvHeaders.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {csvHeaders.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => insertPlaceholder(col)}
                className="px-1.5 py-0.5 text-[10px] font-mono rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
              >
                {`{{${col}}}`}
              </button>
            ))}
          </div>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Text Transform
          </span>
          <select
            value={layer.textTransform}
            onChange={(e) =>
              updateField({ textTransform: e.target.value as TextTransform })
            }
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-50"
          >
            <option value="none">Original text</option>
            <option value="uppercase">UPPERCASE</option>
            <option value="lowercase">lowercase</option>
            <option value="titlecase">Title Case</option>
            <option value="sentencecase">Sentence case</option>
          </select>
        </label>

        <div className="flex items-center justify-between gap-2 pt-1">
          <label className="flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              checked={layer.autoFit}
              onChange={(e) => updateField({ autoFit: e.target.checked })}
              className="accent-neutral-950 dark:accent-white"
            />
            <span>Auto-fit long text</span>
          </label>
          {layer.autoFit && (
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-neutral-500">Min</span>
              <input
                type="number"
                min={4}
                max={layer.fontSize}
                value={layer.minFontSize}
                onChange={(e) =>
                  updateField({
                    minFontSize: Math.max(4, Number(e.target.value) || 8),
                  })
                }
                className="w-14 px-1.5 py-0.5 text-xs font-mono rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
              />
            </div>
          )}
        </div>
      </section>

      {/* Typography */}
      <section className="p-3 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm flex flex-col gap-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
          Typography
        </h3>

        <FontSelector
          selectedFamily={layer.fontFamily}
          selectedFontId={layer.fontId}
          fonts={fonts}
          localFontsLoaded={localFontsLoaded}
          localFontsSupported={localFontsSupported}
          onSelectFont={(fontFamily, fontId) =>
            updateField({ fontFamily, fontId })
          }
          onRequestLocalFonts={onRequestLocalFonts}
          onUploadFontFile={onUploadFontFile}
          onDeleteCustomFont={onDeleteCustomFont}
        />

        <div className="grid grid-cols-2 gap-2">
          {numInput(
            'Font Size (pt)',
            layer.fontSize,
            (v) => updateField({ fontSize: Math.max(4, Math.min(300, v)) }),
            { min: 4, max: 300, step: 1 },
          )}
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Weight
            </span>
            <select
              value={layer.fontWeight}
              onChange={(e) => {
                const w = Number(e.target.value);
                updateField({ fontWeight: w, bold: w >= 600 });
              }}
              className="w-full px-2 py-1.5 text-xs font-mono rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
            >
              {FONT_WEIGHTS.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() =>
              updateField({
                bold: !layer.bold,
                fontWeight: !layer.bold ? 700 : 400,
              })
            }
            className={`py-1.5 text-xs font-bold rounded-lg border ${
              layer.bold
                ? 'bg-neutral-950 text-white border-neutral-950 dark:bg-white dark:text-neutral-950 dark:border-white'
                : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900'
            }`}
          >
            Bold
          </button>
          <button
            type="button"
            onClick={() => updateField({ italic: !layer.italic })}
            className={`py-1.5 text-xs italic rounded-lg border ${
              layer.italic
                ? 'bg-neutral-950 text-white border-neutral-950 dark:bg-white dark:text-neutral-950 dark:border-white'
                : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900'
            }`}
          >
            Italic
          </button>
          <button
            type="button"
            onClick={() => updateField({ underline: !layer.underline })}
            className={`py-1.5 text-xs underline rounded-lg border ${
              layer.underline
                ? 'bg-neutral-950 text-white border-neutral-950 dark:bg-white dark:text-neutral-950 dark:border-white'
                : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900'
            }`}
          >
            Underline
          </button>
        </div>

        <div>
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mb-1">
            Horizontal Align
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(['left', 'center', 'right'] as TextAlign[]).map((align) => (
              <button
                key={align}
                type="button"
                onClick={() => updateField({ textAlign: align })}
                className={`py-1 text-xs capitalize rounded-lg border ${
                  layer.textAlign === align
                    ? 'bg-neutral-950 text-white border-neutral-950 dark:bg-white dark:text-neutral-950 dark:border-white'
                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900'
                }`}
              >
                {align}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mb-1">
            Vertical Align
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(['top', 'middle', 'bottom'] as VerticalAlign[]).map((valign) => (
              <button
                key={valign}
                type="button"
                onClick={() => updateField({ verticalAlign: valign })}
                className={`py-1 text-xs capitalize rounded-lg border ${
                  layer.verticalAlign === valign
                    ? 'bg-neutral-950 text-white border-neutral-950 dark:bg-white dark:text-neutral-950 dark:border-white'
                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900'
                }`}
              >
                {valign}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {numInput(
            'Line Height',
            layer.lineHeight,
            (v) => updateField({ lineHeight: Math.max(0.6, Math.min(4, v)) }),
            { min: 0.6, max: 4, step: 0.05 },
          )}
          {numInput(
            'Letter Sp.',
            layer.letterSpacing,
            (v) => updateField({ letterSpacing: Math.max(-10, Math.min(50, v)) }),
            { min: -10, max: 50, step: 0.5 },
          )}
          {numInput(
            'Word Sp.',
            layer.wordSpacing,
            (v) => updateField({ wordSpacing: Math.max(-10, Math.min(50, v)) }),
            { min: -10, max: 50, step: 0.5 },
          )}
        </div>
      </section>

      {/* Color & Opacity */}
      <section className="p-3 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm flex flex-col gap-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
          Color &amp; Opacity
        </h3>

        <div className="flex items-center gap-2">
          <input
            type="color"
            value={layer.color}
            onChange={(e) =>
              updateField({ color: e.target.value.toUpperCase() })
            }
            className="w-10 h-9 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-transparent cursor-pointer shrink-0"
            aria-label="Text color picker"
          />
          <label className="flex-1 flex flex-col gap-0.5">
            <span className="text-[10px] text-neutral-500">HEX</span>
            <input
              type="text"
              value={layer.color}
              onChange={(e) => {
                const val = e.target.value;
                if (/^#[0-9A-Fa-f]{0,6}$/.test(val)) {
                  updateField({ color: val.toUpperCase() });
                }
              }}
              onBlur={() => {
                if (!/^#[0-9A-Fa-f]{6}$/.test(layer.color)) {
                  updateField({ color: rgbToHex(rgb.r, rgb.g, rgb.b) });
                }
              }}
              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(['r', 'g', 'b'] as const).map((channel) => (
            <label key={channel} className="flex flex-col gap-0.5">
              <span className="text-[10px] uppercase text-neutral-500">
                {channel}
              </span>
              <input
                type="number"
                min={0}
                max={255}
                value={rgb[channel]}
                onChange={(e) => {
                  const next = {
                    ...rgb,
                    [channel]: Math.max(
                      0,
                      Math.min(255, Number(e.target.value) || 0),
                    ),
                  };
                  updateField({ color: rgbToHex(next.r, next.g, next.b) });
                }}
                className="w-full px-2 py-1 text-xs font-mono rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
              />
            </label>
          ))}
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
            <span>Opacity</span>
            <span className="font-mono">{Math.round(layer.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={layer.opacity}
            onChange={(e) =>
              updateField({ opacity: parseFloat(e.target.value) })
            }
            className="w-full accent-neutral-950 dark:accent-white"
          />
        </div>
      </section>

      {/* Position, Size & Transform */}
      <section className="p-3 rounded-xl border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-sm flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
            Position &amp; Transform
          </h3>
          <button
            type="button"
            onClick={() => onResetLayerPosition(layer.id)}
            className="px-2 py-0.5 text-[10px] rounded-md border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            Reset Pos
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {numInput('X (pt)', layer.x, (v) => updateField({ x: v }))}
          {numInput('Y (pt)', layer.y, (v) => updateField({ y: v }))}
          {numInput(
            'Width (pt)',
            layer.width,
            (v) => updateField({ width: Math.max(20, v) }),
            { min: 20 },
          )}
          {numInput(
            'Height (pt)',
            layer.height,
            (v) => updateField({ height: Math.max(12, v) }),
            { min: 12 },
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {numInput(
            'Rotation',
            layer.rotation,
            (v) => updateField({ rotation: ((v % 360) + 360) % 360 }),
            { min: -360, max: 360, step: 1 },
          )}
          {numInput(
            'Scale X',
            layer.scaleX,
            (v) => updateField({ scaleX: Math.max(0.2, Math.min(5, v)) }),
            { min: 0.2, max: 5, step: 0.05 },
          )}
          {numInput(
            'Scale Y',
            layer.scaleY,
            (v) => updateField({ scaleY: Math.max(0.2, Math.min(5, v)) }),
            { min: 0.2, max: 5, step: 0.05 },
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => onCenterLayer(layer.id, 'x')}
            className="px-2 py-1.5 text-[11px] rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            Center Horizontal
          </button>
          <button
            type="button"
            onClick={() => onCenterLayer(layer.id, 'y')}
            className="px-2 py-1.5 text-[11px] rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            Center Vertical
          </button>
        </div>
      </section>
    </aside>
  );
}

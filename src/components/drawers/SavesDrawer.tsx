import { useRef } from 'react';
import { Download, FileText, FolderDown, Save, Trash2, Upload } from 'lucide-react';
import { useI18n } from '../../services/i18n';
import {
  downloadJsonBackup,
  exportColonyPdfDossier,
  parseJsonBackup,
} from '../../services/saveManager';
import { useSimStore } from '../../store/useSimStore';
import { TactileButton } from '../TactileButton';

export function SavesDrawer() {
  const { t, tp, tip, formatDate } = useI18n();
  const slots = useSimStore((s) => s.ui.slots);
  const activeSlotId = useSimStore((s) => s.world.activeSlotId);
  const saveToSlot = useSimStore((s) => s.ui.saveToSlot);
  const loadFromSlot = useSimStore((s) => s.ui.loadFromSlot);
  const deleteSlot = useSimStore((s) => s.ui.deleteSlot);
  const importSaveData = useSimStore((s) => s.ui.importSaveData);
  const pushToast = useSimStore((s) => s.ui.pushToast);
  const buildSaveSnapshot = useSimStore((s) => s.buildSaveSnapshot);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportPdf = () => {
    const snap = buildSaveSnapshot();
    exportColonyPdfDossier(snap);
    pushToast(t('notices.pdfReady'), 'success');
  };

  const handleExportJson = () => {
    const snap = buildSaveSnapshot();
    downloadJsonBackup(snap);
    pushToast(t('notices.jsonReady'), 'success');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const migrated = parseJsonBackup(text);
    if (!migrated) {
      pushToast(t('notices.jsonInvalid'), 'warning');
      return;
    }
    await importSaveData(migrated);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Three IndexedDB slots */}
      <div className="space-y-2.5">
        {[1, 2, 3].map((slotId) => {
          const summary = slots[slotId - 1] ?? null;
          const isCurrent = activeSlotId === slotId;

          return (
            <div
              key={slotId}
              className="flex flex-col gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-primary)]">
                  <span>Slot {slotId}</span>
                  {isCurrent && (
                    <span className="text-xs font-medium text-[var(--color-accent-solar)]">
                      · Active
                    </span>
                  )}
                </div>
                {summary ? (
                  <p className="mt-0.5 font-numeric text-xs text-[var(--color-ink-secondary)]">
                    {summary.seed} · {tp('hud.module', summary.buildingCount)} · {summary.sprintsCompleted}{' '}
                    sprints · {formatDate(summary.savedAt)}
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">Empty slot</p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <TactileButton
                  variant="primary"
                  size="sm"
                  dataTip={`Save active colony into slot ${slotId}`}
                  onClick={() => void saveToSlot(slotId)}
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{t('sheets.saveNow')}</span>
                </TactileButton>

                {summary && (
                  <>
                    <TactileButton
                      variant="secondary"
                      size="sm"
                      dataTip={`Restore colony from slot ${slotId}`}
                      onClick={() => void loadFromSlot(slotId)}
                    >
                      <FolderDown className="h-3.5 w-3.5" />
                      <span>{t('sheets.loadSlot')}</span>
                    </TactileButton>

                    <TactileButton
                      variant="ghost"
                      size="sm"
                      aria-label={`Erase slot ${slotId}`}
                      dataTip={`Erase saved data in slot ${slotId}`}
                      onClick={() => void deleteSlot(slotId)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[var(--color-accent-danger)]" />
                    </TactileButton>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Offline Exports (jsPDF + JSON) */}
      <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--color-border-subtle)] pt-3.5">
        <TactileButton
          variant="orbital"
          size="sm"
          dataTip={tip('exportPdf')}
          onClick={handleExportPdf}
        >
          <FileText className="h-3.5 w-3.5" />
          <span>{t('sheets.exportPdf')}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          dataTip={tip('exportJson')}
          onClick={handleExportJson}
        >
          <Download className="h-3.5 w-3.5" />
          <span>{t('sheets.exportJson')}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          dataTip={tip('importJson')}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="h-3.5 w-3.5" />
          <span>{t('sheets.importJson')}</span>
        </TactileButton>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => void handleFileChange(e)}
        />
      </div>
    </div>
  );
}

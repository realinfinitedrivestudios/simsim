import { useMemo, useState } from 'react';
import {
  CheckSquare,
  FileText,
  Pin,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { resolveBuildingCatalogEntry } from '../../data/catalogCompiler';
import { MICROCOPY } from '../../data/microcopy';
import {
  exportRoadmapMarkdown,
  exportRoadmapPdf,
} from '../../services/exportEngine';
import { useSimStore } from '../../store/useSimStore';
import type { NoteCategory, NoteChecklistItem } from '../../types/simContract';
import { TactileButton } from '../TactileButton';

const CATEGORIES: NoteCategory[] = ['todo', 'design', 'lore', 'bug', 'blueprint', 'voice'];

export function UniversalNotesDrawer() {
  const notes = useSimStore((s) => s.meta.notes);
  const colonyName = useSimStore((s) => s.world.colonyName);
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const buildings = useSimStore((s) => s.world.buildings);
  const selectedBuildingId = useSimStore((s) => s.world.selectedBuildingId);
  const vaultAssets = useSimStore((s) => s.meta.vaultAssets);

  const upsertNote = useSimStore((s) => s.meta.upsertNote);
  const deleteNoteWithUndo = useSimStore((s) => s.meta.deleteNoteWithUndo);
  const pushToast = useSimStore((s) => s.ui.pushToast);

  const [filterCat, setFilterCat] = useState<NoteCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<NoteCategory>('todo');
  const [bodyMarkdown, setBodyMarkdown] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [attachedBuildingId, setAttachedBuildingId] = useState<string>(selectedBuildingId ?? '');
  const [attachedAssetId, setAttachedAssetId] = useState<string>('');
  const [checklistText, setChecklistText] = useState('');
  const [checklist, setChecklist] = useState<NoteChecklistItem[]>([]);

  const worldBuildings = useMemo(
    () => buildings.filter((b) => !b.isGhost && b.worldCode === activePortalCode),
    [buildings, activePortalCode],
  );

  const visibleNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (filterCat !== 'all' && n.category !== filterCat) return false;
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.bodyMarkdown.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  }, [notes, filterCat, searchQuery]);

  const handleAddChecklistLine = () => {
    const label = checklistText.trim();
    if (!label) return;
    setChecklist((prev) => [
      ...prev,
      { id: `chk-${Date.now()}-${prev.length}`, label: label.slice(0, 120), done: false },
    ]);
    setChecklistText('');
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      pushToast('Enter a note title first', 'warning');
      return;
    }
    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean)
      .slice(0, 8);

    upsertNote({
      id: editingId,
      title: cleanTitle,
      category,
      bodyMarkdown,
      checklist,
      tags,
      worldCode: activePortalCode,
      attachedBuildingId: attachedBuildingId || null,
      attachedAssetId: attachedAssetId || null,
    });

    setEditingId(undefined);
    setTitle('');
    setBodyMarkdown('');
    setTagsRaw('');
    setChecklist([]);
  };

  const toggleSavedChecklist = (noteId: string, itemId: string) => {
    const note = notes.find((n) => n.id === noteId);
    if (!note) return;
    upsertNote({
      id: note.id,
      title: note.title,
      category: note.category,
      bodyMarkdown: note.bodyMarkdown,
      checklist: note.checklist.map((c) =>
        c.id === itemId ? { ...c, done: !c.done } : c,
      ),
      tags: note.tags,
      worldCode: note.worldCode,
      attachedBuildingId: note.attachedBuildingId,
      attachedAssetId: note.attachedAssetId,
      pinned: note.pinned,
    });
  };

  const togglePinned = (noteId: string) => {
    const note = notes.find((n) => n.id === noteId);
    if (!note) return;
    upsertNote({
      id: note.id,
      title: note.title,
      category: note.category,
      bodyMarkdown: note.bodyMarkdown,
      checklist: note.checklist,
      tags: note.tags,
      worldCode: note.worldCode,
      attachedBuildingId: note.attachedBuildingId,
      attachedAssetId: note.attachedAssetId,
      pinned: !note.pinned,
    });
  };

  return (
    <div className="space-y-4">
      {/* Offline Roadmap Exports */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3">
        <div className="text-xs font-semibold text-[var(--color-ink-primary)]">
          {notes.length} Local Note{notes.length === 1 ? '' : 's'}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <TactileButton
            variant="secondary"
            size="sm"
            data-testid="notes-export-pdf-btn"
            onClick={() => {
              exportRoadmapPdf(notes, colonyName);
              pushToast(MICROCOPY.notices.pdfReady, 'success');
            }}
          >
            <FileText className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
            <span>{MICROCOPY.notes.exportRoadmapPdf}</span>
          </TactileButton>
          <TactileButton
            variant="secondary"
            size="sm"
            data-testid="notes-export-md-btn"
            onClick={() => {
              exportRoadmapMarkdown(notes, colonyName);
              pushToast('Roadmap Markdown downloaded', 'success');
            }}
          >
            <FileText className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
            <span>{MICROCOPY.notes.exportRoadmapMd}</span>
          </TactileButton>
        </div>
      </div>

      {/* Compose Form */}
      <form
        onSubmit={handleSaveNote}
        className="space-y-2.5 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3.5"
      >
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={MICROCOPY.notes.titlePlaceholder}
            data-testid="note-title-input"
            className="min-w-[160px] flex-1 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-3 py-1.5 text-xs text-[var(--color-ink-primary)]"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as NoteCategory)}
            aria-label="Note category"
            className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.toUpperCase()}
              </option>
            ))}
          </select>
        </div>

        <textarea
          rows={3}
          value={bodyMarkdown}
          onChange={(e) => setBodyMarkdown(e.target.value)}
          placeholder={MICROCOPY.notes.bodyPlaceholder}
          data-testid="note-body-input"
          className="w-full rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] p-2.5 text-xs text-[var(--color-ink-primary)]"
        />

        {/* Quick Checklist Composer */}
        <div className="space-y-1.5">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={checklistText}
              onChange={(e) => setChecklistText(e.target.value)}
              placeholder="Optional checklist item…"
              className="flex-1 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2.5 py-1 text-xs text-[var(--color-ink-primary)]"
            />
            <TactileButton
              variant="secondary"
              size="sm"
              className="min-h-[34px]"
              onClick={handleAddChecklistLine}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add item</span>
            </TactileButton>
          </div>
          {checklist.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {checklist.map((item) => (
                <span
                  key={item.id}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2 py-0.5 text-[11px] text-[var(--color-ink-secondary)]"
                >
                  {item.label}
                  <button
                    type="button"
                    aria-label={`Remove ${item.label}`}
                    onClick={() => setChecklist((prev) => prev.filter((c) => c.id !== item.id))}
                    className="ml-1 text-[var(--color-accent-danger)]"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={tagsRaw}
            onChange={(e) => setTagsRaw(e.target.value)}
            placeholder="Tags (comma-separated)"
            className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2.5 py-1.5 text-xs text-[var(--color-ink-primary)]"
          />
          <select
            value={attachedBuildingId}
            onChange={(e) => setAttachedBuildingId(e.target.value)}
            aria-label="Link building"
            className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2 py-1.5 text-xs text-[var(--color-ink-primary)]"
          >
            <option value="">Link structure (optional)</option>
            {worldBuildings.map((b) => (
              <option key={b.id} value={b.id}>
                {resolveBuildingCatalogEntry(b).name} (Lv {b.level})
              </option>
            ))}
          </select>
          <select
            value={attachedAssetId}
            onChange={(e) => setAttachedAssetId(e.target.value)}
            aria-label="Link vault asset"
            className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-panel)] px-2 py-1.5 text-xs text-[var(--color-ink-primary)]"
          >
            <option value="">Link vault asset (optional)</option>
            {vaultAssets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <TactileButton
          type="submit"
          variant="primary"
          size="sm"
          className="w-full"
          data-testid="save-note-btn"
          dataTip={MICROCOPY.tooltips.notesTab}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{editingId ? 'Update note' : MICROCOPY.notes.saveNote}</span>
        </TactileButton>
      </form>

      {/* Filter Bar */}
      <div className="space-y-2">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search notes & tags…"
          className="w-full rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-1.5 text-xs text-[var(--color-ink-primary)]"
        />
        <div className="flex flex-wrap gap-1">
          <TactileButton
            variant={filterCat === 'all' ? 'primary' : 'ghost'}
            size="sm"
            className="min-h-[32px] px-2.5 text-[11px]"
            onClick={() => setFilterCat('all')}
          >
            All
          </TactileButton>
          {CATEGORIES.map((c) => (
            <TactileButton
              key={c}
              variant={filterCat === c ? 'primary' : 'ghost'}
              size="sm"
              className="min-h-[32px] px-2.5 text-[11px]"
              onClick={() => setFilterCat(c)}
            >
              {c.toUpperCase()}
            </TactileButton>
          ))}
        </div>
      </div>

      {/* Notes Feed */}
      <div className="space-y-2" data-testid="notes-list">
        {visibleNotes.length === 0 ? (
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-4 text-center text-xs text-[var(--color-ink-muted)]">
            {MICROCOPY.notes.emptyNotes}
          </div>
        ) : (
          visibleNotes.map((n) => (
            <article
              key={n.id}
              data-testid="note-card"
              className="space-y-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-[var(--color-surface-panel)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-accent-cyan)]">
                      {n.category.toUpperCase()}
                    </span>
                    <h4 className="text-xs font-bold text-[var(--color-ink-primary)]">
                      {n.title}
                    </h4>
                  </div>
                  {n.tags.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1 text-[10px] text-[var(--color-ink-muted)]">
                      {n.tags.map((t) => (
                        <span key={t}>#{t}</span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <TactileButton
                    variant={n.pinned ? 'primary' : 'ghost'}
                    size="icon"
                    className="min-h-[34px] min-w-[34px]"
                    aria-label={n.pinned ? `Unpin ${n.title}` : `Pin ${n.title}`}
                    onClick={() => togglePinned(n.id)}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </TactileButton>
                  <TactileButton
                    variant="ghost"
                    size="icon"
                    className="min-h-[34px] min-w-[34px]"
                    aria-label={`Delete ${n.title}`}
                    onClick={() => deleteNoteWithUndo(n.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--color-accent-danger)]" />
                  </TactileButton>
                </div>
              </div>

              {n.bodyMarkdown.trim() && (
                <p className="whitespace-pre-wrap text-xs text-[var(--color-ink-secondary)]">
                  {n.bodyMarkdown}
                </p>
              )}

              {n.checklist.length > 0 && (
                <div className="space-y-1 pt-1">
                  {n.checklist.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleSavedChecklist(n.id, c.id)}
                      className="flex w-full items-center gap-2 text-left text-xs text-[var(--color-ink-primary)] hover:text-[var(--color-accent-solar)]"
                    >
                      {c.done ? (
                        <CheckSquare className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-bio)]" />
                      ) : (
                        <Square className="h-3.5 w-3.5 shrink-0 text-[var(--color-ink-muted)]" />
                      )}
                      <span className={c.done ? 'line-through text-[var(--color-ink-muted)]' : ''}>
                        {c.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}

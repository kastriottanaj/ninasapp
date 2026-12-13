'use client';

import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/Icon';
import { ApiError, api } from '@/lib/api';
import type { StaffCategory } from '@/lib/types';

const message = (err: unknown) =>
  err instanceof ApiError ? String(Object.entries(err.body).find(([k]) => k !== 'code')?.[1] ?? 'Could not save.') : 'Could not save.';

/** Menu sections. Their names appear in the app as the category chips. */
export function CategoriesDialog({
  open,
  categories,
  onClose,
  onChanged,
}: {
  open: boolean;
  categories: StaffCategory[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [drafts, setDrafts] = useState<Record<number, { name: string; sort_order: string }>>({});
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- editable copies of the server rows
    setDrafts(Object.fromEntries(categories.map((c) => [c.id, { name: c.name, sort_order: String(c.sort_order ?? 0) }])));
  }, [categories]);

  const run = async (action: () => Promise<unknown>) => {
    setError('');
    try {
      await action();
      onChanged();
    } catch (err) {
      setError(message(err).replace(/^\['?|'?\]$/g, ''));
    }
  };

  const add = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newName.trim()) return;
    const last = Math.max(0, ...categories.map((c) => c.sort_order ?? 0));
    run(async () => {
      await api('staff/menu/categories', { method: 'POST', body: { name: newName, sort_order: last + 10 } });
      setNewName('');
    });
  };

  return (
    <dialog ref={dialog} className="modal" aria-labelledby="cats-title" onClose={onClose}>
      <div className="row">
        <h2 id="cats-title" className="sectiontitle">
          Categories
        </h2>
        <button type="button" className="close" aria-label="Close categories" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <p>The names appear in the app above the dishes. Write them in Albanian. Lower numbers come first.</p>
      {error ? <p className="banner">{error}</p> : null}
      <div className="catlist">
        {categories.map((c) => {
          const draft = drafts[c.id] ?? { name: c.name, sort_order: String(c.sort_order ?? 0) };
          const changed = draft.name !== c.name || draft.sort_order !== String(c.sort_order ?? 0);
          return (
            <div key={c.id} className="catrow">
              <input
                aria-label={`Name of ${c.name}`}
                value={draft.name}
                maxLength={40}
                onChange={(e) => setDrafts((d) => ({ ...d, [c.id]: { ...draft, name: e.target.value } }))}
              />
              <input
                aria-label={`Position of ${c.name}`}
                className="catorder"
                inputMode="numeric"
                value={draft.sort_order}
                onChange={(e) => setDrafts((d) => ({ ...d, [c.id]: { ...draft, sort_order: e.target.value.replace(/\D/g, '') } }))}
              />
              <span className="sub">{c.item_count === 1 ? '1 dish' : `${c.item_count} dishes`}</span>
              <button
                type="button"
                className="smallbtn"
                disabled={!changed}
                onClick={() =>
                  run(() => api(`staff/menu/categories/${c.id}`, { method: 'PATCH', body: { name: draft.name, sort_order: Number(draft.sort_order) || 0 } }))
                }
              >
                Save
              </button>
              <button
                type="button"
                className="textbtn danger"
                disabled={c.item_count > 0}
                title={c.item_count > 0 ? 'Move or delete its dishes first' : undefined}
                onClick={() => window.confirm(`Delete the category ${c.name}?`) && run(() => api(`staff/menu/categories/${c.id}`, { method: 'DELETE' }))}
              >
                Delete
              </button>
            </div>
          );
        })}
      </div>
      <form className="catrow addcat" onSubmit={add}>
        <input aria-label="New category name" placeholder="New category, e.g. Pije" value={newName} maxLength={40} onChange={(e) => setNewName(e.target.value)} />
        <button type="submit" className="primary" disabled={!newName.trim()}>
          Add category
        </button>
      </form>
    </dialog>
  );
}

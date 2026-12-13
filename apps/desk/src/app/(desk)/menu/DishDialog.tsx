'use client';

import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/Icon';
import { ApiError, api, apiForm } from '@/lib/api';
import { euroInput, parseEuro } from '@/lib/format';
import type { StaffCategory, StaffMenuItem } from '@/lib/types';

type Form = {
  name: string;
  description: string;
  category: string;
  price: string;
  sort_order: string;
  is_available: boolean;
  is_featured: boolean;
  is_popular: boolean;
};

const blank = (category: string): Form => ({
  name: '',
  description: '',
  category,
  price: '',
  sort_order: '100',
  is_available: true,
  is_featured: false,
  is_popular: false,
});

const fromDish = (d: StaffMenuItem): Form => ({
  name: d.name,
  description: d.description ?? '',
  category: d.category,
  price: euroInput(d.price_cents),
  sort_order: String(d.sort_order ?? 0),
  is_available: d.is_available ?? true,
  is_featured: d.is_featured ?? false,
  is_popular: d.is_popular ?? false,
});

function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError)) return { form: 'Could not save. Check the connection and try again.' };
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(err.body)) {
    if (key === 'code') continue;
    out[key] = Array.isArray(value) ? String(value[0]) : String(value);
  }
  return Object.keys(out).length ? out : { form: 'Could not save.' };
}

/** Add or edit one dish, including its photo. */
export function DishDialog({
  open,
  dish,
  categories,
  onClose,
  onChanged,
  onSaved,
}: {
  open: boolean;
  dish: StaffMenuItem | null;
  categories: StaffCategory[];
  onClose: () => void;
  onChanged: () => void;
  onSaved: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<Form>(blank(categories[0]?.slug ?? ''));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [createdDish, setCreatedDish] = useState<StaffMenuItem | null>(null);
  const currentDish = dish ?? createdDish;

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      setForm(dish ? fromDish(dish) : blank(categories[0]?.slug ?? ''));
      setFile(null);
      setRemovePhoto(false);
      setErrors({});
      setCreatedDish(null);
      d.showModal();
    } else if (!open && d.open) d.close();
  }, [open, dish, categories]);

  useEffect(() => {
    if (!file) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- derived from the chosen file
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const shownPhoto = preview ?? (removePhoto ? null : currentDish?.photo_url ?? null);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const price = parseEuro(form.price);
    if (!form.name.trim()) return setErrors({ name: 'Enter a name.' });
    if (price === null) return setErrors({ price_cents: 'Enter a price such as 4.50.' });
    const body = {
      name: form.name,
      description: form.description,
      category: form.category,
      price_cents: price,
      sort_order: Number(form.sort_order) || 0,
      is_available: form.is_available,
      is_featured: form.is_featured,
      is_popular: form.is_popular,
    };
    setBusy(true);
    setErrors({});
    try {
      const saved = currentDish
        ? await api<StaffMenuItem>(`staff/menu/items/${currentDish.id}`, { method: 'PATCH', body })
        : await api<StaffMenuItem>('staff/menu/items', { method: 'POST', body });
      if (!currentDish) setCreatedDish(saved);
      if (file) {
        const upload = new FormData();
        upload.append('photo', file);
        try {
          await apiForm(`staff/menu/items/${saved.id}/photo`, upload);
        } catch (err) {
          const detail = err instanceof ApiError ? String(err.body.detail ?? 'The photo was not saved.') : 'The photo was not saved.';
          setErrors({ photo: `${saved.name} was saved, but not the photo: ${detail}` });
          onChanged();
          return;
        }
      } else if (removePhoto && currentDish?.photo_url) {
        await api(`staff/menu/items/${saved.id}/photo`, { method: 'DELETE' });
      }
      onSaved(dish ? `${saved.name} saved.` : `${saved.name} added to the menu.`);
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!currentDish || !window.confirm(`Delete ${currentDish.name} from the menu? Past orders keep their lines.`)) return;
    setBusy(true);
    try {
      await api(`staff/menu/items/${currentDish.id}`, { method: 'DELETE' });
      onSaved(`${currentDish.name} deleted.`);
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="modal dishmodal"
      aria-labelledby="dish-title"
      onClose={onClose}
      onCancel={(event) => { if (busy) event.preventDefault(); }}
    >
      <form onSubmit={save} noValidate>
        <div className="row">
          <h2 id="dish-title" className="sectiontitle">
            {currentDish ? `Edit ${currentDish.name}` : 'Add a dish'}
          </h2>
          <button type="button" className="close" aria-label="Close" onClick={onClose} disabled={busy}>
            <Icon name="close" />
          </button>
        </div>
        <div className="formgrid">
          <label className="field wide2">
            Name (shown in the app)
            <input value={form.name} maxLength={80} onChange={(e) => set('name', e.target.value)} required aria-invalid={!!errors.name} />
            {errors.name ? <span className="formerror">{errors.name}</span> : null}
          </label>
          <label className="field wide2">
            Description
            <textarea value={form.description} maxLength={200} rows={2} onChange={(e) => set('description', e.target.value)} />
            {errors.description ? <span className="formerror">{errors.description}</span> : null}
          </label>
          <label className="field">
            Category
            <span className="selectwrap">
              <select value={form.category} onChange={(e) => set('category', e.target.value)}>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
              <Icon name="down" />
            </span>
            {errors.category ? <span className="formerror">{errors.category}</span> : null}
          </label>
          <label className="field">
            Price (€)
            <input value={form.price} inputMode="decimal" placeholder="4.50" onChange={(e) => set('price', e.target.value)} aria-invalid={!!errors.price_cents} />
            {errors.price_cents ? <span className="formerror">{errors.price_cents}</span> : null}
          </label>
          <label className="field">
            Position in the menu
            <input value={form.sort_order} inputMode="numeric" onChange={(e) => set('sort_order', e.target.value.replace(/\D/g, ''))} />
            <span className="hint">Lower numbers come first.</span>
          </label>
          <fieldset className="checks wide2">
            <label>
              <input type="checkbox" checked={form.is_available} onChange={(e) => set('is_available', e.target.checked)} />
              Available to order
            </label>
            <label>
              <input type="checkbox" checked={form.is_popular} onChange={(e) => set('is_popular', e.target.checked)} />
              Show under “Më të preferuarat” on Kreu
            </label>
            <label>
              <input type="checkbox" checked={form.is_featured} onChange={(e) => set('is_featured', e.target.checked)} />
              Big banner on Kreu (one dish at a time)
            </label>
          </fieldset>
          <div className="field wide2">
            Photo
            <div className="photorow">
              {shownPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element -- local preview or the API's JPEG
                <img className="dishphoto" src={shownPhoto} alt="" />
              ) : (
                <span className="dishphoto nophoto">
                  <Icon name="photo" />
                </span>
              )}
              <div className="photoactions">
                <label className="outline filebtn">
                  {shownPhoto ? 'Replace photo' : 'Choose photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      setFile(e.target.files?.[0] ?? null);
                      setRemovePhoto(false);
                    }}
                  />
                </label>
                {shownPhoto ? (
                  <button
                    type="button"
                    className="textbtn"
                    onClick={() => {
                      setFile(null);
                      setRemovePhoto(true);
                    }}
                  >
                    Remove photo
                  </button>
                ) : null}
                <span className="hint">JPEG, PNG or WebP, up to 10 MB. Location and camera details are removed.</span>
              </div>
            </div>
            {errors.photo ? <span className="formerror">{errors.photo}</span> : null}
          </div>
        </div>
        {errors.form ? <p className="formerror">{errors.form}</p> : null}
        <div className="dialogactions">
          {currentDish ? (
            <button type="button" className="textbtn danger" onClick={remove} disabled={busy}>
              Delete dish
            </button>
          ) : (
            <span />
          )}
          <div className="titleactions">
            <button type="button" className="outline" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Saving…' : currentDish ? 'Save' : 'Add dish'}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}

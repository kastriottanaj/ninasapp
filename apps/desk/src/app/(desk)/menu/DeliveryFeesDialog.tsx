'use client';

import { useEffect, useRef, useState } from 'react';

import { useDesk } from '@/components/DeskShell';
import { Icon } from '@/components/Icon';
import { ApiError, api } from '@/lib/api';
import { euroInput, parseEuro } from '@/lib/format';
import type { StaffZone } from '@/lib/types';

type Draft = { name: string; fee: string; is_active: boolean };

const draftOf = (z: StaffZone): Draft => ({ name: z.name, fee: euroInput(z.fee_cents), is_active: z.is_active ?? true });

/** The delivery fee of each zone. A guest’s pin takes the first zone, from the top, that contains it. */
export function DeliveryFeesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { toast } = useDesk();
  const dialog = useRef<HTMLDialogElement>(null);
  const [zones, setZones] = useState<StaffZone[] | null>(null);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState<number | null>(null);

  const load = async () => {
    try {
      const rows = await api<StaffZone[]>('staff/zones');
      setZones(rows);
      setDrafts(Object.fromEntries(rows.map((z) => [z.id, draftOf(z)])));
      setError('');
    } catch {
      setError('Cannot load the delivery zones. Close and try again.');
    }
  };

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open) {
      if (!d.open) d.showModal();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- fresh server values each time it opens
      load();
    } else if (d.open) d.close();
  }, [open]);

  const save = async (zone: StaffZone) => {
    const draft = drafts[zone.id];
    const fee = parseEuro(draft.fee, { allowZero: true });
    if (fee === null) return setError(`Enter a fee for ${zone.name} such as 1.50, or 0 for free delivery.`);
    setError('');
    setSaving(zone.id);
    try {
      const updated = await api<StaffZone>(`staff/zones/${zone.id}`, {
        method: 'PATCH',
        body: { name: draft.name, fee_cents: fee, is_active: draft.is_active },
      });
      setZones((rows) => rows?.map((row) => row.id === updated.id ? updated : row) ?? null);
      setDrafts((current) => ({ ...current, [updated.id]: draftOf(updated) }));
      toast(`${updated.name}: delivery fee saved.`);
    } catch (err) {
      const body = err instanceof ApiError ? err.body : {};
      const first = Object.entries(body).find(([k]) => k !== 'code')?.[1];
      setError(first ? String(Array.isArray(first) ? first[0] : first) : 'Could not save. Check the connection and try again.');
    } finally {
      setSaving(null);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="modal feesmodal"
      aria-labelledby="fees-title"
      onClose={onClose}
      onCancel={(e) => { if (saving !== null) e.preventDefault(); }}
    >
      <div className="row">
        <h2 id="fees-title" className="sectiontitle">
          Delivery fees
        </h2>
        <button type="button" className="close" aria-label="Close delivery fees" disabled={saving !== null} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <p>
        The first zone that contains a guest’s pin determines availability and the fee. Use 0 for free delivery.
        Switching that zone off stops delivery to the pin. Open delivery quotes refresh automatically and placed orders keep their fee.
      </p>
      {error ? <p className="banner">{error}</p> : null}
      {zones === null && !error ? <p className="empty">Loading…</p> : null}
      <div className="catlist">
        {zones?.map((z, i) => {
          const draft = drafts[z.id] ?? draftOf(z);
          const changed = JSON.stringify(draft) !== JSON.stringify(draftOf(z));
          const set = (next: Partial<Draft>) => setDrafts((d) => ({ ...d, [z.id]: { ...(d[z.id] ?? draftOf(z)), ...next } }));
          const isSaving = saving === z.id;
          return (
            <div key={z.id} className={`catrow zonerow${draft.is_active ? '' : ' off'}`}>
              <span className="zoneorder" aria-hidden="true">
                {i + 1}
              </span>
              <input aria-label={`Name of ${z.name}`} value={draft.name} maxLength={60} disabled={isSaving} onChange={(e) => set({ name: e.target.value })} />
              <span className="feefield">
                <input aria-label={`Delivery fee for ${z.name} in euros`} inputMode="decimal" value={draft.fee} disabled={isSaving} onChange={(e) => set({ fee: e.target.value })} />
                <span aria-hidden="true">€</span>
              </span>
              <label className="switch">
                <input type="checkbox" checked={draft.is_active} disabled={isSaving} onChange={(e) => set({ is_active: e.target.checked })} />
                {draft.is_active ? 'Delivers' : 'Off'}
              </label>
              <button type="button" className="smallbtn" disabled={!changed || saving !== null} onClick={() => save(z)} aria-label={`Save ${z.name}`}>
                Save
              </button>
            </div>
          );
        })}
      </div>
      <p className="hint">Changing where a zone ends (its area on the map) is a developer task for now.</p>
    </dialog>
  );
}

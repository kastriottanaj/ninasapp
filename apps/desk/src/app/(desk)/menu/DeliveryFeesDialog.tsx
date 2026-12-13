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
    const fee = draft.fee.trim() === '0' ? 0 : parseEuro(draft.fee);
    if (fee === null) return setError(`Enter a fee for ${zone.name} such as 1.50, or 0 for free delivery.`);
    setError('');
    try {
      await api(`staff/zones/${zone.id}`, { method: 'PATCH', body: { name: draft.name, fee_cents: fee, is_active: draft.is_active } });
      toast(`${draft.name}: delivery fee saved.`);
      await load();
    } catch (err) {
      const body = err instanceof ApiError ? err.body : {};
      const first = Object.entries(body).find(([k]) => k !== 'code')?.[1];
      setError(first ? String(Array.isArray(first) ? first[0] : first) : 'Could not save. Check the connection and try again.');
    }
  };

  return (
    <dialog ref={dialog} className="modal feesmodal" aria-labelledby="fees-title" onClose={onClose}>
      <div className="row">
        <h2 id="fees-title" className="sectiontitle">
          Delivery fees
        </h2>
        <button type="button" className="close" aria-label="Close delivery fees" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <p>
        A guest’s pin takes the first zone, from the top, that contains it, and the app shows that zone’s fee. New fees apply to
        new orders within a minute; orders already placed keep their fee. Use 0 for free delivery, or switch a zone off to stop
        delivering there.
      </p>
      {error ? <p className="banner">{error}</p> : null}
      {zones === null && !error ? <p className="empty">Loading…</p> : null}
      <div className="catlist">
        {zones?.map((z, i) => {
          const draft = drafts[z.id] ?? draftOf(z);
          const changed = JSON.stringify(draft) !== JSON.stringify(draftOf(z));
          const set = (next: Partial<Draft>) => setDrafts((d) => ({ ...d, [z.id]: { ...draft, ...next } }));
          return (
            <div key={z.id} className={`catrow zonerow${draft.is_active ? '' : ' off'}`}>
              <span className="zoneorder" aria-hidden="true">
                {i + 1}
              </span>
              <input aria-label={`Name of ${z.name}`} value={draft.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} />
              <span className="feefield">
                <input aria-label={`Delivery fee for ${z.name} in euros`} inputMode="decimal" value={draft.fee} onChange={(e) => set({ fee: e.target.value })} />
                <span aria-hidden="true">€</span>
              </span>
              <label className="switch">
                <input type="checkbox" checked={draft.is_active} onChange={(e) => set({ is_active: e.target.checked })} />
                {draft.is_active ? 'Delivers' : 'Off'}
              </label>
              <button type="button" className="smallbtn" disabled={!changed} onClick={() => save(z)} aria-label={`Save ${z.name}`}>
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

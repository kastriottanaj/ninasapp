'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

import { PageHeading } from '@/components/DeskShell';
import { Icon } from '@/components/Icon';
import { StatusBadge } from '@/components/StatusBadge';
import { api } from '@/lib/api';
import { coords, directionsUrl, mapsUrl } from '@/lib/format';
import type { Deliveries } from '@/lib/types';
import { usePolling } from '@/lib/usePolling';

const DeskMap = dynamic(() => import('@/components/DeskMap').then((m) => m.DeskMap), { ssr: false });

export function MapView() {
  const params = useSearchParams();
  const router = useRouter();
  const { data, error } = usePolling<Deliveries>((signal) => api('staff/deliveries', { signal }), 8000, 'deliveries');
  const orders = data?.orders ?? [];
  const requested = Number(params.get('order')) || null;
  const selected = orders.find((o) => o.number === requested) ?? orders[0] ?? null;
  const select = (n: number) => router.replace(`/map?order=${n}`, { scroll: false });
  const pins = orders
    .filter((o) => o.lat != null && o.lng != null)
    .map((o) => ({ id: o.number, lat: o.lat!, lng: o.lng!, label: String(o.number), ariaLabel: `Show order ${o.number} delivery location` }));
  const pickup = data?.pickup;
  const store = pickup?.lat != null && pickup?.lng != null ? { lat: pickup.lat, lng: pickup.lng, name: pickup.name } : null;
  const hasPin = selected?.lat != null && selected?.lng != null;

  return (
    <>
      <PageHeading
        kicker="Dispatch"
        title="Delivery map"
        side={
          <span className="stamp">
            <Icon name="pin" />
            {orders.length} active {orders.length === 1 ? 'delivery' : 'deliveries'}
          </span>
        }
      />
      {error ? <p className="banner">Cannot reach the order server. Retrying…</p> : null}
      <div className="maplayout spacer">
        <section className="panel" aria-labelledby="locations-title">
          <div className="panelhead">
            <h2 id="locations-title">Delivery locations</h2>
          </div>
          <div className="mapcontent">
            <div className="mapwrap large">
              <DeskMap pins={pins} selectedId={selected?.number ?? null} onSelect={select} store={store} />
            </div>
            {selected ? (
              <div className="row mapfooter">
                <div className="address" style={{ margin: 0 }}>
                  <Icon name="pin" />
                  <div>
                    <b style={{ fontSize: 17 }}>{selected.address_line || 'Address missing'}</b>
                    {selected.address_details ? <small style={{ fontSize: 15, color: 'var(--ink)' }}>{selected.address_details}</small> : null}
                    <small>
                      #{selected.number} · {selected.customer_name}
                      {hasPin ? ` · ${coords(selected.lat!, selected.lng!)}` : ' · no pin supplied (address only)'}
                    </small>
                  </div>
                </div>
                {hasPin ? (
                  <div className="titleactions">
                    <a className="smallbtn" href={directionsUrl(selected.lat!, selected.lng!)} target="_blank" rel="noopener noreferrer">
                      Directions <Icon name="external" />
                    </a>
                    <a className="smallbtn" href={mapsUrl(selected.lat!, selected.lng!)} target="_blank" rel="noopener noreferrer">
                      Open in Maps <Icon name="external" />
                    </a>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="muted" style={{ marginTop: 12 }}>
                No active deliveries. {pickup ? `Pickup orders are collected at ${pickup.name}${pickup.address ? `, ${pickup.address}` : ''}.` : ''}
              </p>
            )}
          </div>
        </section>
        <section className="panel" aria-labelledby="deliveries-title">
          <div className="panelhead">
            <h2 id="deliveries-title">Delivery orders</h2>
            <span className="count">{orders.length}</span>
          </div>
          <div role="list">
            {orders.map((o) => (
              <button
                type="button"
                role="listitem"
                key={o.number}
                className={`locbtn${selected?.number === o.number ? ' on' : ''}`}
                aria-current={selected?.number === o.number ? 'true' : undefined}
                onClick={() => select(o.number)}
              >
                <Icon name="pin" />
                <span className="threadtext">
                  <strong>
                    #{o.number} · {o.customer_name}
                  </strong>
                  <small>{o.address_line}{o.lat == null ? ' · no pin' : ''}</small>
                </span>
                <StatusBadge status={o.status} />
              </button>
            ))}
          </div>
          {selected ? (
            <div style={{ padding: '6px 20px 20px' }}>
              <Link className="primary wide" href={`/orders?order=${selected.number}`}>
                Open order #{selected.number}
              </Link>
            </div>
          ) : null}
        </section>
      </div>
    </>
  );
}

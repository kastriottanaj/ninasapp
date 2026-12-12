'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';

import { ACTION_LABEL, coords, directionsUrl, money, phone, time } from '@/lib/format';
import type { PickupPoint, StaffOrder } from '@/lib/types';

import { Icon } from './Icon';
import { StatusBadge } from './StatusBadge';

const DeskMap = dynamic(() => import('./DeskMap').then((m) => m.DeskMap), { ssr: false });

export function OrderTicket({
  order,
  pickup,
  busy,
  onAdvance,
}: {
  order: StaffOrder;
  pickup: PickupPoint | null;
  busy: boolean;
  onAdvance: (order: StaffOrder) => void;
}) {
  const isDelivery = order.fulfillment === 'delivery';
  const hasPin = order.lat != null && order.lng != null;
  const store = pickup?.lat != null && pickup?.lng != null ? { lat: pickup.lat, lng: pickup.lng, name: pickup.name } : null;
  const action = order.next_status ? ACTION_LABEL[order.next_status] : null;

  return (
    <section className="panel" aria-labelledby="ticket-title">
      <div className="panelhead">
        <div>
          <div className="eyebrow">Order detail</div>
          <div className="minihead">
            <h2 id="ticket-title">#{order.number}</h2>
            <StatusBadge status={order.status} />
          </div>
        </div>
        <span className="stamp">
          <Icon name="clock" />
          {time(order.created_at)}
        </span>
      </div>
      <div className="details">
        {isDelivery ? (
          <>
            <div className="mapwrap small">
              {hasPin ? (
                <DeskMap
                  pins={[{ id: order.number, lat: order.lat!, lng: order.lng!, label: String(order.number), ariaLabel: `Order ${order.number} delivery location` }]}
                  selectedId={order.number}
                  store={store}
                  zoom={16}
                />
              ) : (
                <p className="mapnote">No pin supplied for this order. Use the address below.</p>
              )}
            </div>
            <div className="address">
              <Icon name="pin" />
              <div>
                <b>{order.address_line || 'Address missing'}</b>
                {order.address_details ? <small>{order.address_details}</small> : null}
                <small>
                  {order.customer_name} · Customer delivery address{order.zone_name ? ` · ${order.zone_name}` : ''}
                </small>
                {hasPin ? (
                  <small>
                    <Link className="textbtn" href={`/map?order=${order.number}`}>
                      View delivery location
                    </Link>{' '}
                    ·{' '}
                    <a className="textbtn" href={directionsUrl(order.lat!, order.lng!)} target="_blank" rel="noopener noreferrer">
                      Directions
                    </a>{' '}
                    · {coords(order.lat!, order.lng!)}
                  </small>
                ) : null}
              </div>
            </div>
          </>
        ) : (
          <div className="address">
            <Icon name="bag" />
            <div>
              <b>Pickup at {pickup?.name ?? 'the restaurant'}</b>
              {pickup?.address ? <small>{pickup.address}</small> : null}
              <small>{order.customer_name} collects at the counter</small>
            </div>
          </div>
        )}

        <dl className="factgrid">
          <dt>Guest</dt>
          <dd>{order.customer_name}</dd>
          <dt>Phone</dt>
          <dd>
            <a href={`tel:${order.customer_phone}`}>{phone(order.customer_phone)}</a>
          </dd>
          <dt>Method</dt>
          <dd>{isDelivery ? 'Delivery' : 'Pickup'}</dd>
          <dt>Payment</dt>
          <dd>Cash on {isDelivery ? 'delivery' : 'pickup'}</dd>
        </dl>
        {order.note ? (
          <p className="note">
            <b>Note:</b> {order.note}
          </p>
        ) : null}

        <div className="itemlines">
          {order.lines.map((line, i) => (
            <div className="itemline" key={i}>
              <span>
                {line.quantity} × {line.name}
              </span>
              <span>{money(line.line_total_cents)}</span>
            </div>
          ))}
          <div className="itemline">
            <span>Food subtotal</span>
            <span>{money(order.food_cents)}</span>
          </div>
          <div className="itemline">
            <span>Delivery fee</span>
            <span>{money(order.delivery_cents)}</span>
          </div>
          <div className="itemline totalrow">
            <b>Total</b>
            <b>{money(order.total_cents)}</b>
          </div>
        </div>
        {action ? (
          <button type="button" className="primary wide" disabled={busy} onClick={() => onAdvance(order)}>
            <Icon name="check" />
            {busy ? 'Saving…' : action}
          </button>
        ) : (
          <p className="muted" style={{ marginTop: 12 }}>
            Completed at {time(order.status_changed_at)}.
          </p>
        )}
      </div>
    </section>
  );
}

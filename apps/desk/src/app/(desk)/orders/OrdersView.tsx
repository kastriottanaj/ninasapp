'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useDesk, PageHeading } from '@/components/DeskShell';
import { Icon } from '@/components/Icon';
import { OrderTicket } from '@/components/OrderTicket';
import { RecentMessages } from '@/components/RecentMessages';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiError, api } from '@/lib/api';
import { STATUS_LABEL, money, time } from '@/lib/format';
import type { Deliveries, PickupPoint, StaffOrder } from '@/lib/types';
import { usePolling } from '@/lib/usePolling';

const SCOPES = [
  ['active', 'Active orders'],
  ['all', 'All orders'],
  ['new', 'New'],
  ['preparing', 'Preparing'],
  ['ready', 'Ready'],
  ['completed', 'Completed'],
] as const;

function useDebounced<T>(value: T, ms: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function OrdersView() {
  const params = useSearchParams();
  const router = useRouter();
  const { overview, refreshOverview, toast } = useDesk();
  const [scope, setScope] = useState<string>('active');
  const [query, setQuery] = useState('');
  const q = useDebounced(query.trim(), 250);
  const selected = Number(params.get('order')) || null;
  const [detail, setDetail] = useState<StaffOrder | null>(null); // a selected order outside the current filter
  const [pickup, setPickup] = useState<PickupPoint | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: orders, error, refresh, setData } = usePolling<StaffOrder[]>(
    (signal) => api(`staff/orders?scope=${scope}&q=${encodeURIComponent(q)}`, { signal }),
    5000,
    `${scope}|${q}`,
  );

  useEffect(() => {
    api<Deliveries>('staff/deliveries').then((d) => setPickup(d.pickup)).catch(() => {});
  }, []);

  const select = useCallback(
    (number: number) => router.replace(`/orders?order=${number}`, { scroll: false }),
    [router],
  );

  // Pin the selection in the URL the first time orders load, so a newly arriving order never
  // swaps the ticket the admin is reading.
  useEffect(() => {
    if (!selected && orders && orders.length > 0) select(orders[0].number);
  }, [selected, orders, select]);

  // The ticket always reflects the latest polled data; orders outside the filter are fetched once.
  const fromList = orders?.find((o) => o.number === selected) ?? null;
  const missing = selected != null && orders != null && fromList == null;
  useEffect(() => {
    if (!missing || selected == null) return;
    let live = true;
    api<StaffOrder>(`staff/orders/${selected}`)
      .then((o) => live && setDetail(o))
      .catch(() => live && setDetail(null));
    return () => {
      live = false;
    };
  }, [missing, selected]);
  const ticket = fromList ?? (detail?.number === selected ? detail : null);

  const replaceOrder = (updated: StaffOrder) => {
    setDetail((d) => (d?.number === updated.number ? updated : d));
    setData((list) => list?.map((o) => (o.number === updated.number ? updated : o)) ?? list);
  };

  const advance = async (order: StaffOrder) => {
    if (!order.next_status) return;
    setBusy(true);
    try {
      const updated = await api<StaffOrder>(`staff/orders/${order.number}/transition`, {
        method: 'POST',
        body: { to_status: order.next_status, expected_version: order.version },
      });
      replaceOrder(updated);
      toast(`Order #${updated.number} · ${STATUS_LABEL[updated.status]}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.body.order) {
        const fresh = err.body.order as StaffOrder;
        replaceOrder(fresh);
        toast(`#${fresh.number} was already changed on another screen. It is now ${STATUS_LABEL[fresh.status]}.`, 'warn');
      } else {
        toast('The order was not updated. Check the connection and try again.', 'warn');
      }
    } finally {
      setBusy(false);
      refresh();
      refreshOverview();
    }
  };

  const count = orders?.length ?? 0;
  const metrics = useMemo(
    () => [
      { caption: 'Active orders', value: overview?.active_orders, icon: 'orders' as const, cls: 'mi0' },
      { caption: 'In the kitchen', value: overview?.in_kitchen, icon: 'kitchen' as const, cls: 'mi1' },
      { caption: 'Unread conversations', value: overview?.unread_conversations, icon: 'message' as const, cls: 'mi2' },
    ],
    [overview],
  );

  return (
    <>
      <PageHeading
        kicker="Service overview"
        title="Order desk"
        side={
          <span className="stamp">
            <Icon name="clock" />
            {overview ? `${overview.new_orders} new` : '…'}
          </span>
        }
      />
      <div className="metrics">
        {metrics.map((m) => (
          <div className="metric" key={m.caption}>
            <span className="caption">{m.caption}</span>
            <b>{m.value ?? '–'}</b>
            <span className={`metricicon ${m.cls}`}>
              <Icon name={m.icon} />
            </span>
          </div>
        ))}
      </div>
      {error ? <p className="banner">Cannot reach the order server. Showing the last loaded orders; retrying…</p> : null}
      <div className="layout">
        <div>
          <section className="panel" aria-labelledby="queue-title">
            <div className="panelhead">
              <h2 id="queue-title">Order queue</h2>
              <span className="count">{count} in view</span>
            </div>
            <div className="tools">
              <label className="search">
                <Icon name="search" />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search orders" aria-label="Search orders" />
              </label>
              <label className="selectwrap">
                <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Order status">
                  {SCOPES.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <Icon name="down" />
              </label>
            </div>
            <div className="tablehead" aria-hidden="true">
              <span>Order / guest</span>
              <span>Method</span>
              <span>Status</span>
              <span>Total</span>
            </div>
            <div role="list" aria-label="Orders">
              {orders === null ? (
                <p className="empty">Loading orders…</p>
              ) : orders.length === 0 ? (
                <p className="empty">{q ? 'No orders match this search.' : 'No orders in this view yet.'}</p>
              ) : (
                orders.map((o) => (
                  <button
                    type="button"
                    role="listitem"
                    key={o.number}
                    className={`order${ticket?.number === o.number ? ' on' : ''}`}
                    aria-current={ticket?.number === o.number ? 'true' : undefined}
                    onClick={() => select(o.number)}
                  >
                    <span>
                      <span className="orderstrong">#{o.number}</span>
                      <span className="customer">
                        {o.customer_name} · {time(o.created_at)}
                      </span>
                    </span>
                    <span className="fulfil">
                      <Icon name={o.fulfillment === 'delivery' ? 'pin' : 'bag'} />
                      {o.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}
                    </span>
                    <StatusBadge status={o.status} />
                    <span className="money">{money(o.total_cents)}</span>
                  </button>
                ))
              )}
            </div>
          </section>
          <RecentMessages />
        </div>
        {ticket ? (
          <OrderTicket order={ticket} pickup={pickup} busy={busy} onAdvance={advance} />
        ) : (
          <section className="panel">
            <p className="empty">
              Select an order to see its ticket. New orders from the app appear here automatically.{' '}
              <Link href="/map">Open the delivery map</Link>
            </p>
          </section>
        )}
      </div>
    </>
  );
}

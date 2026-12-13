'use client';

import { useCallback, useEffect, useState } from 'react';

import { PageHeading, useDesk } from '@/components/DeskShell';
import { Icon } from '@/components/Icon';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import type { StaffMenu, StaffMenuItem } from '@/lib/types';

import { CategoriesDialog } from './CategoriesDialog';
import { DeliveryFeesDialog } from './DeliveryFeesDialog';
import { DishDialog } from './DishDialog';

/** The restaurant’s menu, as guests see it in the app. Every change is saved on the server at once. */
export function MenuView() {
  const { toast } = useDesk();
  const [menu, setMenu] = useState<StaffMenu | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<StaffMenuItem | 'new' | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [feesOpen, setFeesOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setMenu(await api<StaffMenu>('staff/menu'));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of server data
    load();
  }, [load]);

  const setAvailable = async (item: StaffMenuItem, available: boolean) => {
    try {
      await api(`staff/menu/items/${item.id}`, { method: 'PATCH', body: { is_available: available } });
      toast(available ? `${item.name} can be ordered again.` : `${item.name} is marked as not available.`);
    } catch {
      toast('Could not save. Check the connection and try again.', 'warn');
    }
    load();
  };

  const saved = (message: string) => {
    setEditing(null);
    toast(message);
    load();
  };

  return (
    <>
      <PageHeading
        kicker="Menu"
        title="Menu"
        side={
          <div className="titleactions">
            <button type="button" className="outline" onClick={() => setFeesOpen(true)}>
              Delivery fees
            </button>
            <button type="button" className="outline" onClick={() => setCategoriesOpen(true)}>
              Categories
            </button>
            <button type="button" className="primary" onClick={() => setEditing('new')} disabled={!menu?.categories.length}>
              <Icon name="plus" />
              Add dish
            </button>
          </div>
        }
      />
      <p className="lede">Dishes, prices and delivery fees. Guests see changes in the app within a minute; prices in orders always come from here.</p>
      {failed ? <p className="banner">Cannot load the menu. Check the connection and reload the page.</p> : null}
      {menu === null && !failed ? <p className="empty">Loading…</p> : null}
      {menu?.categories.map((category) => {
        const items = menu.items.filter((i) => i.category === category.slug);
        return (
          <section key={category.id} className="panel menusection" aria-labelledby={`cat-${category.id}`}>
            <div className="panelhead">
              <h2 id={`cat-${category.id}`}>{category.name}</h2>
              <span className="count">{items.length === 1 ? '1 dish' : `${items.length} dishes`}</span>
            </div>
            {items.length === 0 ? <p className="empty">No dishes yet.</p> : null}
            {items.map((item) => (
              <div key={item.id} className={`dishrow${item.is_available ? '' : ' off'}`}>
                {item.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- the API serves fixed-size JPEGs
                  <img className="dishthumb" src={item.photo_url} alt="" />
                ) : (
                  <span className="dishthumb nophoto" title={item.image_key ? 'Demo photo built into the app' : 'No photo yet'}>
                    <Icon name="photo" />
                  </span>
                )}
                <div className="dishtext">
                  <strong>{item.name}</strong>
                  {item.description ? <small>{item.description}</small> : null}
                  <span className="dishtags">
                    {item.is_featured ? <span className="count">Banner on Kreu</span> : null}
                    {item.is_popular ? <span className="count">Më të preferuarat</span> : null}
                    {!item.photo_url && item.image_key ? <span className="count">Demo photo</span> : null}
                  </span>
                </div>
                <span className="money">{money(item.price_cents)}</span>
                <label className="switch">
                  <input type="checkbox" checked={item.is_available} onChange={(e) => setAvailable(item, e.target.checked)} />
                  {item.is_available ? 'Available' : 'Not available'}
                </label>
                <button type="button" className="smallbtn" onClick={() => setEditing(item)} aria-label={`Edit ${item.name}`}>
                  Edit
                </button>
              </div>
            ))}
          </section>
        );
      })}
      {menu ? (
        <DishDialog
          open={editing !== null}
          dish={editing === 'new' ? null : editing}
          categories={menu.categories}
          onClose={() => setEditing(null)}
          onChanged={load}
          onSaved={saved}
        />
      ) : null}
      <DeliveryFeesDialog open={feesOpen} onClose={() => setFeesOpen(false)} />
      {menu ? (
        <CategoriesDialog
          open={categoriesOpen}
          categories={menu.categories}
          onClose={() => setCategoriesOpen(false)}
          onChanged={load}
        />
      ) : null}
    </>
  );
}

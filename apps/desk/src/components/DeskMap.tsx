'use client';

import 'leaflet/dist/leaflet.css';

import type * as Leaflet from 'leaflet';
import { useEffect, useRef, useState } from 'react';

export type MapPin = { id: number; lat: number; lng: number; label: string; ariaLabel: string };
type Store = { lat: number; lng: number; name: string } | null;

const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ?? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const STORE_SVG =
  '<svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 10v10h16V10 M3 10l2-6h14l2 6 M3 10q2 4 4 0 2 4 5 0 2 4 5 0 2 4 4 0 M9 20v-5h5v5"/></svg>';
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

type Instance = { L: typeof Leaflet; map: Leaflet.Map; layer: Leaflet.LayerGroup };

/**
 * Shows the destinations exactly as guests confirmed them. It never asks for the admin device's
 * location. Selecting a pin calls onSelect; the selected pin is highlighted and kept in view.
 */
export function DeskMap({
  pins,
  selectedId,
  onSelect,
  store,
  zoom = 15,
}: {
  pins: MapPin[];
  selectedId: number | null;
  onSelect?: (id: number) => void;
  store: Store;
  zoom?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [instance, setInstance] = useState<Instance | null>(null);
  const activeMap = useRef<Leaflet.Map | null>(null);
  const onSelectRef = useRef(onSelect);
  const lastFocus = useRef('');
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  useEffect(() => {
    let cancelled = false;
    let created: Leaflet.Map | null = null;
    import('leaflet').then((L) => {
      if (cancelled || !host.current) return;
      // Leaflet 1.9 can finish an animated zoom after remove() has deleted its map pane.
      created = L.map(host.current, { zoomControl: true, attributionControl: true, keyboard: true, zoomAnimation: false });
      activeMap.current = created;
      lastFocus.current = '';
      L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(created);
      created.setView([42.6629, 21.1655], 13);
      setInstance({ L, map: created, layer: L.layerGroup().addTo(created) });
    });
    return () => {
      cancelled = true;
      activeMap.current = null;
      created?.remove();
    };
  }, []);

  const pinsKey = JSON.stringify(pins);
  const storeKey = JSON.stringify(store);
  useEffect(() => {
    if (!instance || instance.map !== activeMap.current) return;
    const { L, map, layer } = instance;
    const currentPins: MapPin[] = JSON.parse(pinsKey);
    const currentStore: Store = JSON.parse(storeKey);
    layer.clearLayers();
    if (currentStore) {
      L.marker([currentStore.lat, currentStore.lng], {
        icon: L.divIcon({ className: '', html: `<span class="storepin">${STORE_SVG}</span>`, iconSize: [34, 34], iconAnchor: [17, 17] }),
        keyboard: false,
        title: `${currentStore.name} (pickup point)`,
        zIndexOffset: -100,
      }).addTo(layer);
    }
    for (const pin of currentPins) {
      const on = pin.id === selectedId;
      const marker = L.marker([pin.lat, pin.lng], {
        icon: L.divIcon({ className: '', html: `<span class="pin${on ? ' on' : ''}">${escapeHtml(pin.label)}</span>`, iconSize: [44, 38], iconAnchor: [22, 38] }),
        title: pin.ariaLabel,
        alt: pin.ariaLabel,
        riseOnHover: true,
        zIndexOffset: on ? 1000 : 0,
      });
      marker.on('click', () => onSelectRef.current?.(pin.id));
      marker.on('keypress', (e: Leaflet.LeafletKeyboardEvent) => {
        if (e.originalEvent.key === 'Enter' || e.originalEvent.key === ' ') onSelectRef.current?.(pin.id);
      });
      marker.addTo(layer);
    }
    // Re-centre only when the selection or the set of pins changes, so polling never pulls the
    // map away from where the admin has panned.
    const focusKey = `${selectedId}|${currentPins.map((p) => p.id).join(',')}`;
    if (focusKey === lastFocus.current) return;
    lastFocus.current = focusKey;
    const selected = currentPins.find((p) => p.id === selectedId);
    if (selected) map.setView([selected.lat, selected.lng], Math.max(map.getZoom(), zoom));
    else if (currentPins.length > 1) map.fitBounds(L.latLngBounds(currentPins.map((p) => [p.lat, p.lng])), { padding: [40, 40] });
    else if (currentPins.length === 1) map.setView([currentPins[0].lat, currentPins[0].lng], zoom);
    else if (currentStore) map.setView([currentStore.lat, currentStore.lng], 14);
  }, [instance, pinsKey, storeKey, selectedId, zoom]);

  return <div ref={host} style={{ position: 'absolute', inset: 0 }} role="region" aria-label="Delivery destinations map" />;
}

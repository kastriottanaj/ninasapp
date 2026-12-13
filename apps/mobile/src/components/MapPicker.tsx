import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { sq } from '@/i18n/sq';
import { visibleTiles, type LatLng } from '@/lib/geo';
import { c, font, radius } from '@/theme';

import { MAP_FALLBACK } from './food';
import { Icon } from './Icon';
import { T } from './ui';

// Raster tiles need no API key on iOS or Android. OpenStreetMap's public servers are fine for
// development; production must point EXPO_PUBLIC_MAP_TILE_URL at a tile provider with a usage
// agreement (see docs/owner-checklist.md).
const TILE_URL = process.env.EXPO_PUBLIC_MAP_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = process.env.EXPO_PUBLIC_MAP_ATTRIBUTION ?? sq.address.attribution;
const TILE_HEADERS = Platform.OS === 'web' ? undefined : { 'User-Agent': 'NinasCustomerApp/1.0 (food ordering; Prishtina)' };
const OVERSCAN = 256;
const NUDGE_PX = 40;

export const MIN_ZOOM = 8; // all of Kosovo fits on a phone screen at this zoom
export const MAX_ZOOM = 18;

export function MapPicker({
  center,
  zoom,
  onPan,
  onZoom,
  onInteraction,
  height = 210,
}: {
  center: LatLng;
  zoom: number;
  /** The map was dragged by (dx, dy) screen pixels; the parent moves its centre accordingly. */
  onPan: (dx: number, dy: number) => void;
  onZoom: (zoom: number) => void;
  onInteraction?: (active: boolean) => void;
  height?: number;
}) {
  const [width, setWidth] = useState(0);
  const [failedTiles, setFailedTiles] = useState(0);
  const [drag] = useState(() => new Animated.ValueXY());

  // Stable callbacks from the parent keep one responder alive for the whole gesture.
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => onInteraction?.(true),
        onPanResponderMove: (_e, g) => drag.setValue({ x: g.dx, y: g.dy }),
        onPanResponderRelease: (_e, g) => {
          drag.setValue({ x: 0, y: 0 });
          if (Math.abs(g.dx) + Math.abs(g.dy) > 2) onPan(g.dx, g.dy);
          onInteraction?.(false);
        },
        onPanResponderTerminate: () => {
          drag.setValue({ x: 0, y: 0 });
          onInteraction?.(false);
        },
      }),
    [drag, onPan, onInteraction],
  );

  const tiles = width ? visibleTiles(center, zoom, width + OVERSCAN * 2, height + OVERSCAN * 2) : [];
  const zoomIn = () => onZoom(Math.min(MAX_ZOOM, zoom + 1));
  const zoomOut = () => onZoom(Math.max(MIN_ZOOM, zoom - 1));

  return (
    <View
      style={[styles.wrap, { height }]}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={sq.address.mapLabel}
      accessibilityActions={[
        { name: 'north', label: sq.address.nudge.north },
        { name: 'south', label: sq.address.nudge.south },
        { name: 'east', label: sq.address.nudge.east },
        { name: 'west', label: sq.address.nudge.west },
        { name: 'zoomIn', label: sq.address.zoomIn },
        { name: 'zoomOut', label: sq.address.zoomOut },
      ]}
      onAccessibilityAction={({ nativeEvent }) => {
        const action = nativeEvent.actionName;
        if (action === 'north') onPan(0, NUDGE_PX);
        if (action === 'south') onPan(0, -NUDGE_PX);
        if (action === 'east') onPan(-NUDGE_PX, 0);
        if (action === 'west') onPan(NUDGE_PX, 0);
        if (action === 'zoomIn') zoomIn();
        if (action === 'zoomOut') zoomOut();
      }}
    >
      <Image source={MAP_FALLBACK} style={[StyleSheet.absoluteFill, { opacity: 0.45 }]} contentFit="cover" />
      <Animated.View
        {...responder.panHandlers}
        style={[StyleSheet.absoluteFill, { transform: drag.getTranslateTransform() }]}
        aria-hidden
      >
        {/* Tiles never take the gesture (on web an <img> would start a native image drag). */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {tiles.map((t) => (
            <Image
              key={t.key}
              source={{ uri: TILE_URL.replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y)), headers: TILE_HEADERS }}
              style={{ position: 'absolute', left: t.left - OVERSCAN, top: t.top - OVERSCAN, width: 256, height: 256 }}
              cachePolicy="disk"
              transition={0}
              onError={() => setFailedTiles((n) => n + 1)}
            />
          ))}
        </View>
      </Animated.View>
      <View pointerEvents="none" style={[styles.pinLayer, { top: height / 2 - 44 }]} aria-hidden>
        <View style={styles.halo} />
        <Icon name="pin" size={44} color={c.forest} strokeWidth={2.2} />
      </View>
      <View style={styles.zoom} aria-hidden>
        <Pressable accessibilityLabel={sq.address.zoomIn} onPress={zoomIn} style={styles.zoomButton}>
          <Icon name="plus" size={18} />
        </Pressable>
        <Pressable accessibilityLabel={sq.address.zoomOut} onPress={zoomOut} style={[styles.zoomButton, { borderTopWidth: 1, borderTopColor: c.border }]}>
          <Icon name="minus" size={18} />
        </Pressable>
      </View>
      <View pointerEvents="none" style={styles.attribution} aria-hidden>
        <T style={styles.attributionText}>{failedTiles > 3 ? sq.address.mapFailed : ATTRIBUTION}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: '#E9EDDF', marginTop: 4, marginBottom: 12 },
  pinLayer: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  halo: { position: 'absolute', top: 12, width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(17,62,43,0.16)' },
  zoom: { position: 'absolute', right: 8, top: 8, backgroundColor: '#FFFAF3', borderRadius: 10, borderWidth: 1, borderColor: c.border, overflow: 'hidden' },
  zoomButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  attribution: { position: 'absolute', right: 6, bottom: 4, backgroundColor: 'rgba(255,250,243,0.85)', borderRadius: 4, paddingHorizontal: 4 },
  attributionText: { fontSize: 10, fontFamily: font.regular, color: '#445443' },
});

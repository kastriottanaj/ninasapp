import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { createQuote } from '@/api/client';
import { useMenu } from '@/api/queries';
import { MapPicker } from '@/components/MapPicker';
import { StickyFooter } from '@/components/StickyFooter';
import { Button, Field, Heading, Notice, T, TextLink } from '@/components/ui';
import { sq } from '@/i18n/sq';
import { panBy, round6, type LatLng } from '@/lib/geo';
import { locateOnce, pointFor, streetFor } from '@/lib/location';
import { euro } from '@/lib/money';
import { useDebounced } from '@/lib/useDebounced';
import { cartLines, useCart } from '@/state/cart';
import { c, font, gutter } from '@/theme';

const PRISHTINA: LatLng = { lat: 42.6629, lng: 21.1655 };
type LocStatus = null | 'locating' | 'denied' | 'servicesOff' | 'unavailable' | 'approximate';

export default function AddressScreen() {
  const saved = useCart((s) => s.destination);
  const items = useCart((s) => s.items);
  const { setDestination, setFulfillment } = useCart.getState();
  const { data: menu } = useMenu();
  const pickup = menu?.restaurant.pickup;

  const [view, setView] = useState<{ center: LatLng; zoom: number }>(() =>
    saved ? { center: { lat: saved.lat, lng: saved.lng }, zoom: 17 } : { center: PRISHTINA, zoom: 15 },
  );
  const { center, zoom } = view;
  const [street, setStreet] = useState(saved?.addressLine ?? '');
  const [details, setDetails] = useState(saved?.addressDetails ?? '');
  const streetTyped = useRef(!!saved?.addressLine);
  const [locStatus, setLocStatus] = useState<LocStatus>(null);
  const [lookupFailed, setLookupFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [mapActive, setMapActive] = useState(false);
  const [moved, setMoved] = useState(!!saved);

  // Zone and fee always come from the server for the exact pin the guest is looking at.
  const pin = useDebounced({ lat: round6(center.lat), lng: round6(center.lng) }, 450);
  const zone = useQuery({
    queryKey: ['zone', pin, cartLines(items)],
    queryFn: () =>
      createQuote({ fulfillment: 'delivery', items: cartLines(items), destination: { lat: pin.lat, lng: pin.lng, address_line: '', address_details: '' } }),
    enabled: moved,
    staleTime: 60_000,
  });
  const outOfZone = zone.data?.problems.some((p) => p.code === 'out_of_zone') ?? false;

  // Suggest the street for the pin unless the guest typed their own.
  useEffect(() => {
    if (!moved || streetTyped.current) return;
    let live = true;
    streetFor(pin).then((found) => {
      if (!live) return;
      setLookupFailed(!found);
      if (found && !streetTyped.current) setStreet(found);
    });
    return () => {
      live = false;
    };
  }, [pin, moved]);

  const moveTo = (next: LatLng) => {
    setView({ center: next, zoom: 17 });
    setMoved(true);
    setNotFound(false);
  };
  const onPan = useCallback((dx: number, dy: number) => {
    setView((v) => ({ ...v, center: panBy(v.center, v.zoom, dx, dy) }));
    setMoved(true);
    setNotFound(false);
  }, []);
  const onZoom = useCallback((z: number) => setView((v) => ({ ...v, zoom: z })), []);

  const useMyLocation = async () => {
    setLocStatus('locating');
    const result = await locateOnce();
    if (result.kind !== 'ok') return setLocStatus(result.kind);
    streetTyped.current = false;
    moveTo(result.position);
    setLocStatus(result.approximate ? 'approximate' : null);
  };

  const findTyped = async () => {
    const hit = await pointFor(street, 'Prishtinë, Kosovë');
    if (hit) moveTo(hit);
    else setNotFound(true);
  };

  const confirm = () => {
    setDestination({ lat: round6(center.lat), lng: round6(center.lng), addressLine: street.trim(), addressDetails: details.trim() });
    setFulfillment('delivery');
    router.back();
  };

  const statusText =
    locStatus === 'denied'
      ? sq.address.denied
      : locStatus === 'servicesOff'
        ? sq.address.servicesOff
        : locStatus === 'unavailable'
          ? sq.address.unavailable
          : locStatus === 'approximate'
            ? sq.address.approximate
            : null;
  const zoneReady = moved && zone.data && !zone.isFetching && pin.lat === round6(center.lat) && pin.lng === round6(center.lng);
  const canConfirm = street.trim().length >= 3 && !!zoneReady && !outOfZone;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" scrollEnabled={!mapActive}>
        <MapPicker center={center} zoom={zoom} onPan={onPan} onZoom={onZoom} onInteraction={setMapActive} />
        <T style={styles.hint}>{sq.address.mapHint}</T>
        <Button
          variant="secondary"
          icon="crosshair"
          label={locStatus === 'locating' ? sq.address.locating : sq.address.useMyLocation}
          loading={locStatus === 'locating'}
          onPress={useMyLocation}
        />
        {statusText ? (
          <Notice tone={locStatus === 'approximate' ? 'info' : 'warn'} text={statusText}>
            {locStatus === 'denied' ? <TextLink label={sq.address.openSettings} onPress={() => Linking.openSettings()} /> : null}
          </Notice>
        ) : null}

        <Heading level={3}>{sq.address.where}</Heading>
        <Field
          label={sq.address.street}
          value={street}
          onChangeText={(t) => {
            streetTyped.current = true;
            setStreet(t);
          }}
          placeholder={sq.address.streetPlaceholder}
          autoComplete="street-address"
          textContentType="fullStreetAddress"
          returnKeyType="search"
          onSubmitEditing={findTyped}
        />
        {street.trim().length >= 3 ? <TextLink label={sq.address.find} onPress={findTyped} /> : null}
        {lookupFailed && !street ? <T style={styles.hint}>{sq.address.lookupFailed}</T> : null}
        {notFound ? <T style={[styles.hint, { color: c.error }]}>{sq.address.notFound}</T> : null}
        <Field label={sq.address.details} value={details} onChangeText={setDetails} placeholder={sq.address.detailsPlaceholder} />

        <View style={styles.zone} accessibilityLiveRegion="polite">
          {!moved ? (
            <T style={styles.hint}>{sq.address.mapHint}</T>
          ) : zone.isError && !zone.isFetching ? (
            <Notice tone="warn" text={sq.problems.network}>
              <TextLink label={sq.common.retry} onPress={() => zone.refetch()} />
            </Notice>
          ) : !zoneReady ? (
            <T style={styles.hint}>{sq.address.checkingZone}</T>
          ) : outOfZone ? (
            <Notice tone="warn" text={sq.problems.out_of_zone}>
              <Button
                variant="secondary"
                icon="store"
                label={sq.address.switchToPickup}
                onPress={() => {
                  setFulfillment('pickup');
                  router.back();
                }}
              />
            </Notice>
          ) : zone.data?.delivery_cents != null ? (
            <T style={styles.zoneText}>{sq.address.zone(zone.data.zone_name, euro(zone.data.delivery_cents))}</T>
          ) : null}
        </View>
        {pickup && outOfZone ? <T style={styles.hint}>{pickup.address}</T> : null}
      </ScrollView>
      <StickyFooter>
        <Button label={sq.address.confirm} disabled={!canConfirm} onPress={confirm} />
      </StickyFooter>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: gutter, paddingTop: 4, paddingBottom: 24 },
  hint: { fontSize: 13, color: '#51614F', marginVertical: 6, lineHeight: 18 },
  zone: { marginTop: 8, minHeight: 28 },
  zoneText: { fontFamily: font.bold, color: c.forest, fontSize: 15 },
});

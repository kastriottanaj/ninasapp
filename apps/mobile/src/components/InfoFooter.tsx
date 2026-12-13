import Constants from 'expo-constants';
import { StyleSheet, View } from 'react-native';

import { useMenu } from '@/api/queries';
import { T, TextLink } from '@/components/ui';
import { sq } from '@/i18n/sq';
import { callRestaurant, openPublicPage } from '@/lib/pages';
import { c, font } from '@/theme';

/** The end of Kreu: the restaurant's address and phone, the privacy and support links, the app version. */
export function InfoFooter() {
  const version = Constants.expoConfig?.version;
  const restaurant = useMenu().data?.restaurant;
  const phone = restaurant?.phone;
  const e164 = restaurant?.phone_e164;
  return (
    <View style={styles.footer}>
      {restaurant ? (
        <View style={styles.contact}>
          <T style={styles.name}>{restaurant.pickup.name}</T>
          {restaurant.pickup.address ? <T style={styles.address}>{restaurant.pickup.address}</T> : null}
          {phone && e164 ? (
            <TextLink label={sq.info.call(phone)} accessibilityHint={sq.info.callHint} onPress={() => callRestaurant(e164)} style={styles.call} />
          ) : null}
        </View>
      ) : null}
      <View style={styles.row}>
        <TextLink label={sq.info.privacy} accessibilityHint={sq.info.opensPage} onPress={() => openPublicPage('privacy')} />
        <T style={styles.dot} aria-hidden>
          ·
        </T>
        <TextLink label={sq.info.support} accessibilityHint={sq.info.opensPage} onPress={() => openPublicPage('support')} />
      </View>
      {version ? <T style={styles.version}>{sq.info.version(version)}</T> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { alignItems: 'center', marginTop: 26, gap: 2 },
  contact: { alignItems: 'center', marginBottom: 6 },
  name: { fontFamily: font.semibold, fontSize: 14, color: c.ink },
  address: { fontSize: 13, color: c.muted, textAlign: 'center' },
  call: { alignSelf: 'center', paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'center' },
  dot: { color: c.muted, fontSize: 13 },
  version: { color: c.muted, fontSize: 12 },
});

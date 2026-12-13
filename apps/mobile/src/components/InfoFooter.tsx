import Constants from 'expo-constants';
import { StyleSheet, View } from 'react-native';

import { T, TextLink } from '@/components/ui';
import { sq } from '@/i18n/sq';
import { openPublicPage } from '@/lib/pages';
import { c } from '@/theme';

/** The privacy policy and support links at the end of Kreu, with the app version for support calls. */
export function InfoFooter() {
  const version = Constants.expoConfig?.version;
  return (
    <View style={styles.footer}>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'center' },
  dot: { color: c.muted, fontSize: 13 },
  version: { color: c.muted, fontSize: 12 },
});

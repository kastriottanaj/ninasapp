import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type ViewStyle } from 'react-native';

import { c, font, radius } from '@/theme';

import { Icon, type IconName } from './Icon';

export function T({ style, ...props }: TextProps) {
  return <Text maxFontSizeMultiplier={2} {...props} style={[styles.body, style]} />;
}

export function Heading({ level = 2, style, ...props }: TextProps & { level?: 2 | 3 }) {
  return <T accessibilityRole="header" {...props} style={[level === 2 ? styles.h2 : styles.h3, style]} />;
}

export function Wordmark({ color = c.forest, size = 38 }: { color?: string; size?: number }) {
  return (
    <Text accessibilityRole="header" accessibilityLabel="Nina’s" maxFontSizeMultiplier={1.3} style={[styles.wordmark, { color, fontSize: size, lineHeight: size * 1.12 }]}>
      NINA’S
    </Text>
  );
}

type ButtonProps = Omit<PressableProps, 'children'> & {
  label: string;
  amount?: string;
  loading?: boolean;
  variant?: 'primary' | 'secondary';
  icon?: IconName;
};

export function Button({ label, amount, loading, disabled, variant = 'primary', icon, style, accessibilityLabel, ...props }: ButtonProps) {
  const primary = variant === 'primary';
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (amount ? `${label}, ${amount.replace(' €', ' euro')}` : label)}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      style={(state) => [
        primary ? styles.primary : styles.secondary,
        state.pressed && { opacity: 0.85 },
        inactive && { opacity: 0.6 },
        typeof style === 'function' ? style(state) : style,
      ]}
      {...props}
    >
      {loading ? <ActivityIndicator color={primary ? c.onForest : c.forest} /> : icon ? <Icon name={icon} color={primary ? c.onForest : c.forest} size={20} /> : null}
      <T style={primary ? styles.primaryLabel : styles.secondaryLabel}>{label}</T>
      {amount ? (
        <View style={styles.amountDivider}>
          <T style={styles.primaryLabel}>{amount}</T>
        </View>
      ) : null}
    </Pressable>
  );
}

export function TextLink({
  label,
  onPress,
  accessibilityHint,
  style,
}: {
  label: string;
  onPress: () => void;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      accessibilityHint={accessibilityHint}
      style={[{ paddingVertical: 8, alignSelf: 'flex-start' }, style]}
    >
      <T style={styles.textLink}>{label}</T>
    </Pressable>
  );
}

export function Field({ label, error, ...input }: TextInputProps & { label: string; error?: string | null }) {
  return (
    <View style={styles.field}>
      <T style={styles.fieldLabel} nativeID={`label-${label}`}>
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        accessibilityLabelledBy={`label-${label}`}
        placeholderTextColor="#7A8275"
        maxFontSizeMultiplier={2}
        {...input}
        style={[styles.input, error ? { borderColor: c.error } : null, input.style]}
      />
      {error ? (
        <T style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </T>
      ) : null}
    </View>
  );
}

export function Notice({ text, tone = 'info', children }: { text: string; tone?: 'info' | 'warn'; children?: React.ReactNode }) {
  return (
    <View style={[styles.notice, tone === 'warn' && styles.noticeWarn]} accessibilityLiveRegion="polite">
      <Icon name={tone === 'warn' ? 'alert' : 'check'} size={20} color={tone === 'warn' ? c.error : c.forest} />
      <View style={{ flex: 1, gap: 6 }}>
        <T style={tone === 'warn' ? { color: c.error } : null}>{text}</T>
        {children}
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  body: { fontFamily: font.regular, fontSize: 16, color: c.ink },
  h2: { fontFamily: font.bold, fontSize: 30, lineHeight: 34, letterSpacing: -1.2, marginTop: 16, marginBottom: 10 },
  h3: { fontFamily: font.bold, fontSize: 21, lineHeight: 26, letterSpacing: -0.6, marginTop: 19, marginBottom: 12 },
  wordmark: { fontFamily: font.serif, letterSpacing: 3, textAlign: 'center' },
  small: { fontSize: 13, lineHeight: 17, color: c.muted },
  primary: { backgroundColor: c.forest, borderRadius: 13, minHeight: 50, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  primaryLabel: { color: '#FFFFFF', fontFamily: font.bold, fontSize: 16 },
  amountDivider: { borderLeftWidth: 1, borderLeftColor: '#8D9F8E', paddingLeft: 12 },
  secondary: { backgroundColor: '#FFFAF3', borderWidth: 1, borderColor: c.border, borderRadius: radius.control, minHeight: 46, paddingHorizontal: 14, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  secondaryLabel: { color: c.forest, fontFamily: font.bold, fontSize: 15 },
  textLink: { color: c.forest, fontSize: 13, textDecorationLine: 'underline' },
  field: { marginVertical: 8 },
  fieldLabel: { fontFamily: font.semibold, fontSize: 14, marginBottom: 6 },
  input: { backgroundColor: c.field, borderWidth: 1, borderColor: c.inputBorder, borderRadius: radius.field, paddingHorizontal: 11, paddingVertical: 11, fontSize: 16, fontFamily: font.regular, color: c.ink, minHeight: 46 },
  error: { color: c.error, fontSize: 14, marginTop: 6 },
  notice: { flexDirection: 'row', gap: 10, padding: 13, borderRadius: radius.control, backgroundColor: c.sage, marginVertical: 8, alignItems: 'flex-start' },
  noticeWarn: { backgroundColor: '#F8E3DC' },
});

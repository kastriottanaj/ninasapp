import { Image } from 'expo-image';
import { Pressable, StyleSheet, TextInput, View, type ImageStyle, type StyleProp } from 'react-native';

import type { Fulfillment, MenuCategory, MenuItem, PickupPoint } from '@/api/types';
import { sq } from '@/i18n/sq';
import { euro, euroSpoken } from '@/lib/money';
import type { Destination } from '@/state/cart';
import { c, font, HERO_BACKGROUND, radius } from '@/theme';

import { dishPhoto, heroPhoto } from './food';
import { Icon } from './Icon';
import { T } from './ui';

export function FulfillmentSwitch({ value, onChange }: { value: Fulfillment; onChange: (f: Fulfillment) => void }) {
  return (
    <View style={s.segment} accessibilityRole="radiogroup">
      {(['delivery', 'pickup'] as const).map((option) => {
        const on = value === option;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={sq.fulfillment[option]}
            accessibilityState={{ selected: on, checked: on }}
            onPress={() => onChange(option)}
            style={[s.segmentButton, on && s.segmentOn]}
          >
            <T style={[s.segmentLabel, on && { color: c.onForest }]}>{sq.fulfillment[option]}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function AddressSelector({
  fulfillment,
  destination,
  pickup,
  subtitle,
  onPress,
}: {
  fulfillment: Fulfillment;
  destination: Destination | null;
  pickup: PickupPoint | undefined;
  subtitle?: string;
  onPress?: () => void;
}) {
  const title = fulfillment === 'pickup' ? sq.home.pickupAt(pickup?.name ?? 'Nina’s') : destination?.addressLine || sq.home.chooseAddress;
  const sub = subtitle ?? (fulfillment === 'pickup' ? pickup?.address ?? '' : destination?.addressDetails || (destination ? '' : sq.cart.seeDeliveryFee));
  const content = (
    <>
      <Icon name={fulfillment === 'pickup' ? 'store' : 'pinStem'} size={22} />
      <View style={{ flex: 1 }}>
        <T style={s.addressTitle}>{title}</T>
        {sub ? <T style={s.small}>{sub}</T> : null}
      </View>
      {onPress ? <Icon name="chevron" size={20} /> : null}
    </>
  );
  if (!onPress) return <View style={s.addressLink}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} onPress={onPress} style={({ pressed }) => [s.addressLink, pressed && { opacity: 0.8 }]}>
      {content}
    </Pressable>
  );
}

export function SearchField({ value, onChangeText, onSubmitEditing }: { value: string; onChangeText: (t: string) => void; onSubmitEditing?: () => void }) {
  return (
    <View style={s.search}>
      <Icon name="search" size={20} color={c.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
        placeholder={sq.search.placeholder}
        placeholderTextColor="#7A8275"
        accessibilityLabel={sq.search.label}
        returnKeyType="search"
        autoCorrect={false}
        clearButtonMode="while-editing"
        maxFontSizeMultiplier={2}
        style={s.searchInput}
      />
    </View>
  );
}

/** 'all' or a category slug from the menu. The restaurant manages categories on the desk. */
export type CategoryFilter = string;

export function CategoryChips({
  categories,
  value,
  onChange,
}: {
  categories: MenuCategory[];
  value: CategoryFilter | null;
  onChange: (c: CategoryFilter) => void;
}) {
  const chips = [{ slug: 'all', name: sq.categories.all }, ...categories];
  return (
    <View style={s.chips} accessibilityRole="tablist">
      {chips.map((cat) => {
        const on = value === cat.slug;
        return (
          <Pressable key={cat.slug} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(cat.slug)} style={[s.chip, on && s.chipOn]}>
            <T style={[s.chipLabel, on && { color: c.onForest }]}>{cat.name}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A dish photo, or a plain tile with the dish's initial while the restaurant has not added one. */
export function DishImage({ item, style, hero = false }: { item: MenuItem; style: StyleProp<ImageStyle>; hero?: boolean }) {
  const source = hero ? heroPhoto(item) : dishPhoto(item);
  if (!source) {
    return (
      <View style={[style, s.noPhoto]} aria-hidden>
        <T style={s.noPhotoText}>{item.name.trim().charAt(0).toUpperCase()}</T>
      </View>
    );
  }
  return <Image source={source} style={style} contentFit="cover" contentPosition={hero ? 'right' : 'center'} transition={150} />;
}

function AddButton({ item, onAdd, style, onDark = false }: { item: MenuItem; onAdd: (item: MenuItem) => void; style?: object; onDark?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.is_available ? sq.add(item.name, euroSpoken(item.price_cents)) : sq.addUnavailable(item.name)}
      accessibilityState={{ disabled: !item.is_available }}
      disabled={!item.is_available}
      onPress={() => onAdd(item)}
      hitSlop={6}
      style={({ pressed }) => [s.plus, !item.is_available && { backgroundColor: c.unavailable }, pressed && { opacity: 0.8 }, style]}
    >
      <Icon name="plus" color={onDark ? c.forest : '#fff'} size={22} strokeWidth={2.2} />
    </Pressable>
  );
}

/** The featured banner rebuilt from a text-free photo: name and price are live UI text. */
export function HeroCard({ item, onAdd }: { item: MenuItem; onAdd: (item: MenuItem) => void }) {
  return (
    <View style={s.hero}>
      {/* The demo burger crop fades into the green; any other photo keeps to the right half, clear of the text. */}
      <DishImage item={item} style={[s.heroPhoto, (item.photo_url || item.image_key !== 'burger') && s.heroPhotoHalf]} hero />
      <View style={s.heroCopy}>
        <T style={s.heroTitle} accessibilityRole="header" numberOfLines={3}>
          {item.name}
        </T>
        <View style={s.heroPrice}>
          <T style={s.heroPriceText}>{euro(item.price_cents)}</T>
        </View>
      </View>
      <AddButton item={item} onAdd={onAdd} style={s.heroAdd} onDark />
    </View>
  );
}

export function DishTile({ item, onAdd }: { item: MenuItem; onAdd: (item: MenuItem) => void }) {
  return (
    <View style={[s.tile, !item.is_available && s.dimmed]}>
      <DishImage item={item} style={s.tileImage} />
      <View style={s.tileBody}>
        <T style={s.dishName}>{item.name}</T>
        <T style={s.price}>{item.is_available ? euro(item.price_cents) : sq.menu.unavailable}</T>
        <AddButton item={item} onAdd={onAdd} style={s.tileAdd} />
      </View>
    </View>
  );
}

export function DishRow({ item, onAdd }: { item: MenuItem; onAdd: (item: MenuItem) => void }) {
  return (
    <View style={[s.row, !item.is_available && s.dimmed]}>
      <DishImage item={item} style={s.rowImage} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={s.dishName}>{item.name}</T>
        {item.description ? <T style={s.description}>{item.description}</T> : null}
        <T style={s.price}>{euro(item.price_cents)}</T>
        {!item.is_available ? <T style={s.unavailable}>{sq.menu.unavailable}</T> : null}
      </View>
      <AddButton item={item} onAdd={onAdd} />
    </View>
  );
}

export function Stepper({ name, quantity, onIncrease, onDecrease }: { name: string; quantity: number; onIncrease: () => void; onDecrease: () => void }) {
  return (
    <View style={s.stepper} accessible accessibilityRole="adjustable" accessibilityLabel={sq.cart.quantity(name, quantity)}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'increment' ? onIncrease() : onDecrease())}
    >
      <Pressable accessibilityLabel={quantity === 1 ? sq.cart.remove(name) : sq.cart.decrease(name)} onPress={onDecrease} hitSlop={6} style={s.stepButton}>
        <Icon name={quantity === 1 ? 'trash' : 'minus'} size={20} />
      </Pressable>
      <T style={s.qty}>{quantity}</T>
      <Pressable accessibilityLabel={sq.cart.increase(name)} onPress={onIncrease} hitSlop={6} style={[s.stepButton, s.stepPlus]}>
        <Icon name="plus" size={20} color="#fff" />
      </Pressable>
    </View>
  );
}

export type BillProps = { food: number; delivery: number | null | 'pending'; showTotal: boolean };

export function Bill({ food, delivery, showTotal }: BillProps) {
  const deliveryText = delivery === 'pending' ? sq.bill.calculating : delivery === null ? sq.bill.afterAddress : euro(delivery);
  const total = food + (typeof delivery === 'number' ? delivery : 0);
  return (
    <View style={s.bill}>
      <View style={s.billRow}>
        <T>{sq.bill.food}</T>
        <T style={s.billValue}>{euro(food)}</T>
      </View>
      <View style={s.billRow}>
        <T>{sq.bill.delivery}</T>
        <T style={s.billValue}>{deliveryText}</T>
      </View>
      <View style={[s.billRow, s.grand]}>
        <T style={s.grandText}>{showTotal ? sq.bill.total : sq.bill.subtotal}</T>
        <T style={s.grandText}>{euro(total)}</T>
      </View>
    </View>
  );
}

export const s = StyleSheet.create({
  small: { fontSize: 13, color: c.muted, marginTop: 1 },
  segment: { flexDirection: 'row', borderWidth: 1, borderColor: c.border, backgroundColor: c.segment, borderRadius: radius.control, marginVertical: 10, overflow: 'hidden' },
  segmentButton: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentOn: { backgroundColor: c.forest },
  segmentLabel: { fontFamily: font.bold, fontSize: 14, textAlign: 'center' },
  addressLink: { flexDirection: 'row', alignItems: 'center', gap: 11, borderWidth: 1, borderColor: c.border, backgroundColor: '#FFFAF3', borderRadius: radius.control, minHeight: 50, paddingHorizontal: 12, paddingVertical: 9 },
  addressTitle: { fontFamily: font.bold, fontSize: 15 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderColor: c.searchBorder, borderRadius: 13, minHeight: 46, paddingHorizontal: 12 },
  searchInput: { flex: 1, minHeight: 44, fontSize: 16, fontFamily: font.regular, color: c.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingVertical: 3 },
  chip: { borderWidth: 1, borderColor: c.chipBorder, borderRadius: radius.pill, minHeight: 38, paddingHorizontal: 13, justifyContent: 'center' },
  chipOn: { backgroundColor: c.forest, borderColor: c.forest },
  chipLabel: { fontFamily: font.semibold, fontSize: 14 },
  hero: { backgroundColor: HERO_BACKGROUND, borderRadius: radius.hero, marginVertical: 12, minHeight: 150, overflow: 'hidden', flexDirection: 'row' },
  heroPhoto: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '64%' },
  heroPhotoHalf: { width: '48%' },
  heroCopy: { padding: 18, paddingRight: 8, width: '52%', justifyContent: 'center', gap: 12 },
  heroTitle: { color: '#FFFFFF', fontFamily: font.bold, fontSize: 27, lineHeight: 29, letterSpacing: -0.8 },
  heroPrice: { backgroundColor: c.cream, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'flex-start' },
  heroPriceText: { color: c.forest, fontFamily: font.bold, fontSize: 21 },
  heroAdd: { position: 'absolute', right: 8, bottom: 8, backgroundColor: c.cream },
  tile: { flex: 1, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, borderRadius: radius.card, overflow: 'hidden' },
  tileImage: { width: '100%', height: 105 },
  noPhoto: { backgroundColor: c.sage, alignItems: 'center', justifyContent: 'center' },
  noPhotoText: { fontFamily: font.serif, fontSize: 30, color: c.forest, opacity: 0.55 },
  tileBody: { paddingTop: 8, paddingBottom: 10, paddingLeft: 10, paddingRight: 50, minHeight: 64 },
  tileAdd: { position: 'absolute', right: 7, bottom: 7 },
  dishName: { fontFamily: font.bold, fontSize: 15, lineHeight: 19 },
  description: { fontSize: 12, lineHeight: 16, color: c.muted, marginVertical: 4 },
  price: { color: c.forest, fontFamily: font.bold, fontSize: 14, marginTop: 4 },
  unavailable: { color: c.error, fontFamily: font.semibold, fontSize: 12, marginTop: 2 },
  dimmed: { opacity: 0.62 },
  plus: { backgroundColor: c.forest, borderRadius: radius.add, width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, borderRadius: radius.card, padding: 8, marginVertical: 5 },
  rowImage: { width: 83, height: 82, borderRadius: 9 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  stepPlus: { backgroundColor: c.forest },
  qty: { fontFamily: font.bold, minWidth: 22, textAlign: 'center' },
  bill: { borderWidth: 1, borderColor: c.border, backgroundColor: c.field, borderRadius: radius.card, marginTop: 15, paddingHorizontal: 13, paddingVertical: 4 },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, gap: 12, flexWrap: 'wrap' },
  billValue: { fontFamily: font.semibold },
  grand: { borderTopWidth: 1, borderTopColor: c.border, marginTop: 4 },
  grandText: { fontFamily: font.bold, fontSize: 20 },
});

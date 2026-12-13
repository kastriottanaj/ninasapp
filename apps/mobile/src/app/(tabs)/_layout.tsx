import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';

import { useDropRemovedDishes } from '@/api/queries';
import { Icon, type IconName } from '@/components/Icon';
import { Wordmark } from '@/components/ui';
import { sq } from '@/i18n/sq';
import { useReduceMotion } from '@/lib/useReduceMotion';
import { cartCount, useCart } from '@/state/cart';
import { c, font } from '@/theme';

const ACTIVE = '#0B4B2D';

function label(text: string) {
  // eslint-disable-next-line react/display-name
  return ({ focused, color }: { focused: boolean; color: ColorValue }) => (
    <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: focused ? font.bold : font.medium, fontSize: 12, color }}>
      {text}
    </Text>
  );
}
const icon = (name: IconName) =>
  // eslint-disable-next-line react/display-name
  ({ color }: { color: ColorValue }) => <Icon name={name} color={color} size={23} />;

export default function TabsLayout() {
  const count = useCart((s) => cartCount(s.items));
  const reduceMotion = useReduceMotion();
  useDropRemovedDishes();
  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        headerStyle: { backgroundColor: c.cream },
        headerShadowVisible: false,
        headerTitleAlign: 'center',
        headerTitleStyle: { fontFamily: font.bold, fontSize: 22, color: c.ink },
        tabBarActiveTintColor: ACTIVE,
        tabBarInactiveTintColor: c.ink,
        tabBarStyle: { backgroundColor: c.cream, borderTopColor: c.border },
        tabBarBadgeStyle: { backgroundColor: c.forest, color: '#fff', fontFamily: font.bold, fontSize: 11 },
        sceneStyle: { backgroundColor: c.cream },
        animation: reduceMotion ? 'none' : 'fade',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: sq.tabs.home, headerTitle: () => <Wordmark />, tabBarLabel: label(sq.tabs.home), tabBarIcon: icon('home') }}
      />
      <Tabs.Screen name="menu" options={{ title: sq.menu.title, tabBarLabel: label(sq.tabs.menu), tabBarIcon: icon('menu') }} />
      <Tabs.Screen
        name="cart"
        options={{
          title: sq.cart.title,
          tabBarLabel: label(sq.tabs.cart),
          tabBarIcon: icon('bag'),
          tabBarBadge: count > 0 ? count : undefined,
          tabBarAccessibilityLabel: sq.tabs.cartA11y(count),
        }}
      />
    </Tabs>
  );
}

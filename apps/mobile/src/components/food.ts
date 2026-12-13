import type { ImageSource } from 'expo-image';

import { apiBaseUrl } from '@/api/config';
import type { MenuItem } from '@/api/types';

// Development photography from design/food (owner to confirm rights before release). Dishes
// added on the desk carry their own uploaded photo instead (photo_url), so a new dish never
// needs an app update.
export const FOOD_IMAGES: Record<string, number> = {
  pizza: require('../../assets/food/pizza.webp'),
  burger: require('../../assets/food/burger.webp'),
  wrap: require('../../assets/food/wrap.webp'),
  margarita: require('../../assets/food/margarita.webp'),
  pepperoni: require('../../assets/food/pepperoni.webp'),
};
export const HERO_PHOTO: number = require('../../assets/food/burger-hero-photo.png');
export const MAP_FALLBACK: number = require('../../assets/food/map.webp');

type Photo = ImageSource | number | null;
type WithPhoto = Pick<MenuItem, 'photo_url' | 'image_key'>;

/** The photo uploaded on the desk, else a demo photo bundled with the app, else none. */
export function dishPhoto(item: WithPhoto, base: string = apiBaseUrl()): Photo {
  if (item.photo_url) return { uri: `${base}${item.photo_url}` };
  return FOOD_IMAGES[item.image_key] ?? null;
}

/** The Kreu banner: an uploaded photo, else the wide text-free burger crop made for it, else the dish photo. */
export function heroPhoto(item: WithPhoto, base: string = apiBaseUrl()): Photo {
  if (!item.photo_url && item.image_key === 'burger') return HERO_PHOTO;
  return dishPhoto(item, base);
}

import { dishPhoto, FOOD_IMAGES, HERO_PHOTO, heroPhoto } from '@/components/food';

const base = 'https://api.example.com';

describe('dish photos', () => {
  it('prefers the photo uploaded on the desk', () => {
    expect(dishPhoto({ photo_url: '/api/v1/menu/photos/7/abc.jpg', image_key: 'pizza' }, base)).toEqual({
      uri: 'https://api.example.com/api/v1/menu/photos/7/abc.jpg',
    });
  });

  it('falls back to the demo photo bundled with the app, then to none', () => {
    expect(dishPhoto({ photo_url: null, image_key: 'pizza' }, base)).toBe(FOOD_IMAGES.pizza);
    expect(dishPhoto({ photo_url: null, image_key: '' }, base)).toBeNull();
    expect(dishPhoto({ photo_url: null, image_key: 'unknown' }, base)).toBeNull();
  });

  it('uses the wide burger crop for the demo banner only', () => {
    expect(heroPhoto({ photo_url: null, image_key: 'burger' }, base)).toBe(HERO_PHOTO);
    expect(heroPhoto({ photo_url: '/api/v1/menu/photos/3/d.jpg', image_key: 'burger' }, base)).toEqual({
      uri: 'https://api.example.com/api/v1/menu/photos/3/d.jpg',
    });
    expect(heroPhoto({ photo_url: null, image_key: 'wrap' }, base)).toBe(FOOD_IMAGES.wrap);
  });
});

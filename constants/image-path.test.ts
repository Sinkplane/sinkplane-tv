import { imagePath } from '@/constants/image-path';

describe('imagePath', () => {
  it('returns the path when present and non-empty', () => {
    expect(imagePath({ path: 'https://cdn.test/thumb.jpg' })).toBe('https://cdn.test/thumb.jpg');
  });

  it.each([undefined, null, {}, { path: null }, { path: '' }])(
    'returns undefined for %j',
    (input) => {
      expect(imagePath(input)).toBeUndefined();
    },
  );
});

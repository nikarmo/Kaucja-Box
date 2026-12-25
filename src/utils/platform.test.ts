import { expect, it } from 'vitest';
import { isIOSDevice } from './platform';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';

it.each([
  ['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5, true],
  ['iPad that claims to be a Mac', MAC, 5, true],
  ['Mac', MAC, 0, false],
  ['Android', 'Mozilla/5.0 (Linux; Android 15; Pixel 7)', 5, false],
])('%s', (_name, ua, touch, expected) => {
  expect(isIOSDevice(ua, touch)).toBe(expected);
});

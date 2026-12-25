/** iPadOS introduces itself as a Mac, but no Mac has a touch screen. */
export function isIOSDevice(userAgent: string, maxTouchPoints: number): boolean {
  return /iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && maxTouchPoints > 1);
}

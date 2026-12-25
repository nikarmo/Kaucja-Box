import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { renderVoucherImage } from './voucherImage';
import { buildVoucherLink, type SharedVoucher } from './voucherLink';
import { formatPLN, getVoucherExpiryInfo } from './voucherParser';

export type ShareOutcome = 'shared' | 'copied' | 'cancelled';

export function buildShareText(voucher: SharedVoucher): string {
  const expiry = getVoucherExpiryInfo(voucher);
  const until = expiry.dateIso ? `ważny do ${expiry.shortDate}` : 'bezterminowy';
  return [
    `Kupon ${voucher.store} · ${formatPLN(voucher.amount)} · ${until}`,
    'Można go użyć tylko raz.',
    `Zapisz w Kaucjuszu: ${buildVoucherLink(voucher)}`,
  ].join('\n');
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const isCancel = (err: unknown) =>
  err instanceof Error && (err.name === 'AbortError' || /cancel/i.test(err.message));

/** Rejects when the voucher could be neither shared nor copied. */
export async function shareVoucher(voucher: SharedVoucher): Promise<ShareOutcome> {
  const title = `Kupon ${voucher.store}`;
  const text = buildShareText(voucher);
  // Without a picture the link still carries the whole voucher
  const image = await renderVoucherImage(voucher).catch(() => null);

  if (Capacitor.isNativePlatform()) {
    try {
      const files = image
        ? [
            (
              await Filesystem.writeFile({
                path: 'kupon.png',
                data: await toBase64(image),
                directory: Directory.Cache,
              })
            ).uri,
          ]
        : undefined;
      await Share.share({ title, text, files });
      return 'shared';
    } catch (err) {
      if (isCancel(err)) return 'cancelled';
      throw err;
    }
  }

  if (typeof navigator.share === 'function') {
    const files = image ? [new File([image], 'kupon.png', { type: 'image/png' })] : [];
    const withImage = files.length > 0 && navigator.canShare?.({ files });
    try {
      await navigator.share(withImage ? { title, text, files } : { title, text });
      return 'shared';
    } catch (err) {
      if (isCancel(err)) return 'cancelled';
      // The browser refused to share; copying may still work
    }
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}

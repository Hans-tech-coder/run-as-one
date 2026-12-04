import QRCode from 'qrcode';
import { normalizeKitCode } from '@/lib/kit-code';

/**
 * The picture of a runner's kit-claim QR (QR_KIT_CLAIM_PLAN.md D13), for the
 * payment-confirmed email and the Track page.
 *
 * It draws the code it is given and reads nothing: no database wake, nothing
 * to look up, so it reveals nothing a caller did not already hold. Only a
 * well-formed kit code is drawn, so this is not a general QR generator for
 * anyone's text. A hosted URL rather than a `data:` image because Gmail drops
 * `data:` images; the same code always draws the same picture, so it may be
 * cached for good (Gmail's proxy caches it on its side anyway).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = normalizeKitCode((await params).code);
  if (!code) return new Response('Not found', { status: 404 });

  const png = await QRCode.toBuffer(code, { type: 'png', width: 480, margin: 2, errorCorrectionLevel: 'M' });
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Robots-Tag': 'noindex',
    },
  });
}

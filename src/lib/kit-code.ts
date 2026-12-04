/**
 * The kit code: what a runner's kit-claim QR holds, and how it is written and
 * read back (QR_KIT_CLAIM_PLAN.md D2).
 *
 * The rule this module owns: **a kit code is 12 hex characters, and anything
 * that reduces to them is that code.** The database makes it
 * (`Registration.kitCode`); people see it as `XXXX-XXXX-XXXX`; staff may type
 * it with or without dashes, in any case, or a scanner may add a stray space,
 * and all of those read as the same code. Hex has no O, I or L, so nothing a
 * person types from a screen is ambiguous.
 *
 * Pure, with no database import: the staff phone's scanner reads it as well as
 * the routes.
 */

const KIT_CODE = /^[0-9A-F]{12}$/;

/** The stored form of whatever was scanned or typed, or null when it is not a kit code. */
export function normalizeKitCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const code = input.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return KIT_CODE.test(code) ? code : null;
}

/** `XXXX-XXXX-XXXX`, the way a person reads it off a screen. */
export function formatKitCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, '$1-');
}

/** Where the QR picture of a code is served (`api/kit-qr/[code]`). */
export function kitQrPath(code: string): string {
  return `/api/kit-qr/${code}`;
}

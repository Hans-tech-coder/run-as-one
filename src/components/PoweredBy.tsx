import { SITE_NAME } from '@/lib/site-contact';

/**
 * The "Powered by" credits (owner, 2026-12-28). One per page, never two:
 *
 * - `TriqovaCredit`, the app's developer: the main site's footer, the foot of
 *   the dashboard's sidebar (DashboardShell) and under the sign-in card
 *   (AuthPaperFrame).
 * - `RunAsOneCredit`, on a client's own site (ClientSiteFooter), linked to the
 *   main site of the same deployment (localhost, a preview or runasone.ph):
 *   the name its runners pay.
 *
 * At rest the name is plain text in its surroundings' colour; on hover or
 * keyboard focus a line draws in from left to right and the name takes the
 * app's white (`.powered-by`, globals.css). It opens a new tab, so a runner
 * halfway through registering keeps the form.
 */
function PoweredBy({ name, href, className = '' }: { name: string; href: string; className?: string }) {
  return (
    <span className={`powered-by ${className}`}>
      Powered by{' '}
      <a href={href} target="_blank" rel="noopener" className="powered-by__link">
        {name}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </span>
  );
}

export function TriqovaCredit({ className }: { className?: string }) {
  return <PoweredBy name="Triqova" href="https://triqova.com" className={className} />;
}

export function RunAsOneCredit({ href, className }: { href: string; className?: string }) {
  return <PoweredBy name={SITE_NAME} href={href} className={className} />;
}

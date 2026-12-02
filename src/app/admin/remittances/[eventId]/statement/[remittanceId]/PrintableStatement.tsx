"use client";

import React from 'react';
import { Printer } from 'lucide-react';
import PrintableCopy from '@/app/admin/PrintableCopy';
import './statement-sheet.css';

/**
 * Wraps the shared `PrintableCopy` portal (`admin/PrintableCopy.tsx`) for a
 * remittance statement (`REMITTANCE_STATEMENT_PLAN.md` Batch 3): `@page`
 * margin 0 with repeated top/bottom frame gaps suppresses browser URL/date
 * stamps on forwarded PDFs while allowing multi-page A4 breaks outside the
 * scrolling dashboard shell.
 */
export default function PrintableStatement({
  screen,
  print,
}: {
  screen: React.ReactNode;
  print: React.ReactNode;
}) {
  return (
    <PrintableCopy className="statement-print-copy" print={print}>
      {screen}
    </PrintableCopy>
  );
}

export function PrintStatementButton({ voided = false }: { voided?: boolean }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn-light">
      <Printer size={16} aria-hidden="true" /> {voided ? 'Print Voided Copy' : 'Print / Save as PDF'}
    </button>
  );
}

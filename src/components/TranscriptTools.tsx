'use client';

import { useState } from 'react';
import { Check, FileDown, Link2, Printer } from 'lucide-react';

export function PrintButton({ className = 'btn btn-ghost' }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.print()}>
      <Printer size={16} /> Print
    </button>
  );
}

export function DownloadPdfButton({ id, className = 'btn btn-primary' }: { id: string; className?: string }) {
  return (
    <a href={`/api/reports/transcript/${id}/pdf`} className={className} download>
      <FileDown size={16} /> Download PDF
    </a>
  );
}

export function CopyLinkButton({ className = 'btn btn-ghost' }: { className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          window.prompt('Copy this link:', window.location.href);
        }
      }}
    >
      {copied ? <Check size={16} /> : <Link2 size={16} />} {copied ? 'Link copied' : 'Copy share link'}
    </button>
  );
}

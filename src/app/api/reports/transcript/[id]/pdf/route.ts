import { NextResponse } from 'next/server';
import { getReportCard } from '@/lib/store';
import { buildTranscriptPdf } from '@/lib/pdf';

export const dynamic = 'force-dynamic';

/** GET /api/reports/transcript/:id/pdf — downloads the transcript as an A4 PDF. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await getReportCard(id);
  if (!card) return NextResponse.json({ error: 'Transcript not found.' }, { status: 404 });

  const bytes = await buildTranscriptPdf(card);
  const slug =
    (card.title || 'transcript')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'transcript';
  const filename = `viva-${slug}-${card.year || ''}.pdf`.replace(/-+/g, '-');

  return new Response(Buffer.from(bytes), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  });
}

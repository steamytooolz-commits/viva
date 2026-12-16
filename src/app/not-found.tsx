import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="card mx-auto mt-10 max-w-lg px-6 py-10 text-center">
      <span className="seal mx-auto mb-4 h-12 w-12 text-xl">V</span>
      <h1 className="display text-2xl font-bold">Page not found</h1>
      <p className="muted mt-2 text-sm">This page does not exist, or the record was deleted.</p>
      <Link href="/" className="btn btn-primary mt-5">
        Back to the dashboard
      </Link>
    </div>
  );
}

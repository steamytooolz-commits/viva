'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ClipboardCheck,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Moon,
  Scale,
  ScrollText,
  Settings,
  Sun,
  X,
} from 'lucide-react';

const NAV = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/exams', label: 'Exams & papers', icon: FileText },
  { href: '/marking', label: 'Marking', icon: ClipboardCheck },
  { href: '/moderation', label: 'Chief Examiner', icon: Scale },
  { href: '/grades', label: 'Year mark & finals', icon: GraduationCap },
  { href: '/reports', label: 'Reports', icon: ScrollText },
  { href: '/settings', label: 'Settings', icon: Settings },
];

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-3 no-underline">
      <span className="seal h-10 w-10 text-lg">V</span>
      <span className="leading-tight">
        <span className="display block text-[1.35rem] font-bold tracking-tight text-[#f6efdf]">Viva</span>
        {!compact && <span className="block text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-[#d9b56a]">AI Examination Board</span>}
      </span>
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const t = document.documentElement.getAttribute('data-theme');
    setTheme(t === 'dark' ? 'dark' : 'light');
    setMounted(true);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('viva-theme', next);
    } catch {
      // storage may be blocked
    }
    setTheme(next);
  };

  // The shareable transcript page is standalone and printable.
  if (pathname.startsWith('/transcript/')) {
    return <>{children}</>;
  }

  const ThemeButton = ({ className = '' }: { className?: string }) => (
    <button
      type="button"
      onClick={toggleTheme}
      className={`btn btn-ghost btn-icon no-print ${className}`}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
    >
      {mounted && theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );

  return (
    <div className="min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-[linear-gradient(180deg,#17284d_0%,#101c38_60%,#0c162c_100%)] px-4 py-5 lg:flex">
        <div className="px-2 pb-5">
          <Brand />
        </div>
        <div className="mb-3 h-px bg-[linear-gradient(90deg,transparent,rgba(214,165,69,0.45),transparent)]" />
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className="nav-item" data-active={isActive(pathname, item.href)}>
                <Icon size={18} strokeWidth={1.9} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-[0.72rem] leading-relaxed text-[#c7c2b4]">
          <p className="mb-1 font-semibold uppercase tracking-[0.12em] text-[#d9b56a]">Exam office</p>
          <p>Year marks and finals are kept apart. The Chief Examiner only recommends; you decide.</p>
        </div>
      </aside>

      <div className="lg:pl-64">
        {/* Mobile top bar */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-white/10 bg-[linear-gradient(180deg,#17284d,#101c38)] px-4 py-2.5 lg:hidden">
          <button type="button" className="btn btn-icon text-[#f3ecdc] hover:bg-white/10" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <Brand compact />
          <button
            type="button"
            onClick={toggleTheme}
            className="btn btn-icon text-[#f3ecdc] hover:bg-white/10"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {mounted && theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </header>

        <div className="no-print hidden justify-end px-8 pt-5 lg:flex">
          <ThemeButton />
        </div>

        <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-4 sm:px-6 lg:px-8 lg:pb-12 lg:pt-2">{children}</main>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="no-print fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <button type="button" className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={() => setOpen(false)} aria-label="Close menu" />
          <div className="absolute inset-y-0 left-0 flex w-[82%] max-w-[310px] flex-col bg-[linear-gradient(180deg,#17284d_0%,#101c38_60%,#0c162c_100%)] px-4 py-5 shadow-2xl">
            <div className="flex items-center justify-between px-1 pb-4">
              <Brand />
              <button type="button" className="btn btn-icon text-[#f3ecdc] hover:bg-white/10" onClick={() => setOpen(false)} aria-label="Close menu">
                <X size={20} />
              </button>
            </div>
            <div className="mb-3 h-px bg-[linear-gradient(90deg,transparent,rgba(214,165,69,0.45),transparent)]" />
            <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
              {NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <Link key={item.href} href={item.href} className="nav-item py-3 text-base" data-active={isActive(pathname, item.href)}>
                    <Icon size={19} strokeWidth={1.9} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <p className="mt-3 px-2 text-[0.72rem] leading-relaxed text-[#b9b5a8]">Viva — AI exam board and benchmark. Works best with your phone held upright.</p>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Activity, Dumbbell, House, Menu, Sparkles, Target, UserRound, UtensilsCrossed, X } from 'lucide-react';
import clsx from 'clsx';
import { ThemeToggle } from '@/components/theme/theme-toggle';

const navItems = [
  { href: '/', label: 'Today', icon: House },
  { href: '/metrics', label: 'Metrics', icon: Activity },
  { href: '/nutrition', label: 'Nutrition', icon: UtensilsCrossed },
  { href: '/workout', label: 'Workout', icon: Dumbbell },
  { href: '/goals', label: 'Goals', icon: Target },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="app-shell">
      <div className="app-shell-glow app-shell-glow-primary" aria-hidden="true" />
      <div className="app-shell-glow app-shell-glow-secondary" aria-hidden="true" />
      <header className="topbar">
        <div className="brand-wrap">
          <div className="brand-mark">
            <Sparkles size={18} />
          </div>
          <div>
            <p className="eyebrow">adaptive performance</p>
            <h1 className="brand-title">One Day</h1>
            <p className="brand-subtitle">Take small steps everyday to achive your goals.</p>
          </div>
        </div>

        <nav className="toolbar toolbar-desktop" aria-label="Primary">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx('toolbar-link', active && 'toolbar-link-active')}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="toolbar toolbar-actions toolbar-actions-desktop">
          <ThemeToggle />
          <Link href="/user" className={clsx('toolbar-link user-tab-link', pathname === '/user' && 'toolbar-link-active')}>
            <UserRound size={18} />
            <span>Settings</span>
          </Link>
        </div>

        <div className="mobile-toolbar">
          <ThemeToggle />
          <button
            type="button"
            className="toolbar-link mobile-nav-toggle"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            <span>Menu</span>
          </button>
        </div>
      </header>

      {mobileMenuOpen ? (
        <nav id="mobile-navigation" className="mobile-menu" aria-label="Mobile navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx('toolbar-link mobile-menu-link', active && 'toolbar-link-active')}
                onClick={() => setMobileMenuOpen(false)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <Link
            href="/user"
            className={clsx('toolbar-link mobile-menu-link', pathname === '/user' && 'toolbar-link-active')}
            onClick={() => setMobileMenuOpen(false)}
          >
            <UserRound size={18} />
            <span>Settings</span>
          </Link>
        </nav>
      ) : null}

      <main className="page-frame">{children}</main>
    </div>
  );
}

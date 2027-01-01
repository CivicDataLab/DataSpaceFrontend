'use client';

import React from 'react';

import { useEmbedded } from './[entityType]/[entitySlug]/provider-flow/embed';
import MainFooter from './components/main-footer';
import { MainNav } from './components/main-nav';

interface DashboardLayoutProps {
  children?: React.ReactNode;
}

export default function Layout({ children }: DashboardLayoutProps) {
  const embedded = useEmbedded();

  return (
    <div className="flex min-h-screen flex-col">
      {/* Hidden, not removed, in a drawer: MainNav loads the signed-in user. */}
      <header
        className={embedded ? 'hidden' : 'sticky top-0 z-1 bg-primaryBlue'}
      >
        <MainNav />
      </header>
      <main className="grow">{children}</main>
      {embedded ? null : (
        <footer>
          <MainFooter />
        </footer>
      )}
    </div>
  );
}

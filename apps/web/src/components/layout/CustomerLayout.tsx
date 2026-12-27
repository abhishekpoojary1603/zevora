import React from 'react';
import { Header } from './Header';
import { Footer } from './Footer';
import { MobileBottomNav } from './MobileBottomNav';

export function CustomerLayout({
  children,
  hideFooter = false,
  withBottomBarPadding = false,
}: {
  children: React.ReactNode;
  hideFooter?: boolean;
  withBottomBarPadding?: boolean;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-ivory">
      <Header />
      <main className={`flex-1 ${withBottomBarPadding ? 'pb-40 md:pb-28' : 'pb-20 md:pb-0'}`}>
        {children}
      </main>
      {!hideFooter && <Footer />}
      <MobileBottomNav />
    </div>
  );
}

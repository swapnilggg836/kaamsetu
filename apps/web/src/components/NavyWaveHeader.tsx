'use client';

import React from 'react';

/**
 * Shared navy header with yellow wave curve transitioning into the light page background,
 * matching KaamSetu showcase headers across public and role portals.
 */
export function NavyWaveHeader({
  children,
  paddingTop = '28px',
  paddingBottom = '28px',
}: {
  children: React.ReactNode;
  paddingTop?: string;
  paddingBottom?: string;
}) {
  return (
    <section className="ks-wave-header">
      <div
        className="ks-container"
        style={{
          paddingTop,
          paddingBottom,
        }}
      >
        {children}
      </div>
      <svg
        className="ks-wave-svg"
        viewBox="0 0 1440 72"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0,18 C360,72 1080,0 1440,34 L1440,72 L0,72 Z" fill="#E4B84F" />
        <path d="M0,30 C360,78 1080,10 1440,44 L1440,72 L0,72 Z" fill="#F5F7FA" />
      </svg>
    </section>
  );
}

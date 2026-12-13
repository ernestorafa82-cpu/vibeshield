import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { ScanExperience } from '@/components/scan/ScanExperience';
import { DEFAULT_LOCALE, dictionaries } from '@/data/i18n';

export const metadata: Metadata = {
  title: dictionaries[DEFAULT_LOCALE].meta.scanTitle,
  description: dictionaries[DEFAULT_LOCALE].meta.scanDescription,
};

function ScanPageFallback() {
  return (
    <div className="mx-auto max-w-[1360px] px-5 py-8 sm:px-8 lg:px-10 lg:py-12">
      <div className="h-64 animate-pulse rounded-[30px] border border-[#BFDBFE] bg-white/80" />
    </div>
  );
}

export default function ScanPage() {
  return (
    <main className="min-h-screen bg-porcelain-canvas pt-24 text-[#0E2244]">
      <Suspense fallback={<ScanPageFallback />}>
        <ScanExperience />
      </Suspense>
    </main>
  );
}

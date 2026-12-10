import React from 'react';

export const AnimeGridSkeleton: React.FC<{ count?: number }> = ({ count = 12 }) => (
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="kuro-card-glass-rim overflow-hidden rounded-3xl"
      >
        <div className="kuro-skeleton aspect-[2/3] w-full" />
        <div className="space-y-2 p-3">
          <div className="kuro-skeleton h-3.5 w-4/5 rounded-full" />
          <div className="kuro-skeleton h-3 w-1/2 rounded-full" />
        </div>
      </div>
    ))}
  </div>
);

export const CharacterGridSkeleton: React.FC<{ count?: number }> = ({ count = 12 }) => (
  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="kuro-card-glass-rim overflow-hidden rounded-3xl"
      >
        <div className="kuro-skeleton aspect-[3/4] w-full" />
        <div className="space-y-2 p-3">
          <div className="kuro-skeleton h-4 w-5/6 rounded-full" />
          <div className="kuro-skeleton h-3 w-1/2 rounded-full" />
        </div>
      </div>
    ))}
  </div>
);

export const CharacterDetailSkeleton: React.FC = () => (
  <div className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6">
    <div className="kuro-skeleton kuro-card-glass-rim relative h-[320px] sm:h-[420px] w-full rounded-[28px]" />
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
      <div className="space-y-4">
        <div className="kuro-skeleton kuro-card-glass-rim h-64 w-full rounded-[28px]" />
      </div>
      <div className="lg:col-span-2 space-y-6">
        <div className="space-y-3">
          <div className="kuro-skeleton h-8 w-2/3 rounded-2xl" />
          <div className="kuro-skeleton h-4 w-1/3 rounded-xl" />
        </div>
        <div className="space-y-2.5">
          <div className="kuro-skeleton h-4 w-full rounded-lg" />
          <div className="kuro-skeleton h-4 w-full rounded-lg" />
          <div className="kuro-skeleton h-4 w-3/4 rounded-lg" />
        </div>
      </div>
    </div>
  </div>
);

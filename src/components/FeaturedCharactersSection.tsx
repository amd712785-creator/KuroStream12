import React, { useEffect, useState } from 'react';
import { useCarouselMomentum } from '@/src/hooks/useCarouselMomentum';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { useAuth } from '@/src/context/AuthContext';
import { db, logFirestoreError, OperationType } from '@/src/lib/firebase';
import { collection, getDocs, query, where } from 'firebase/firestore';
import type { CharacterProfile } from '@/src/types/anime';

export const FeaturedCharactersSection: React.FC = () => {
  const { user, authReady } = useAuth();
  const [characters, setCharacters] = useState<CharacterProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const { ref: scrollerRef, momentumHandlers } = useCarouselMomentum<HTMLDivElement>();

  const scrollRail = (direction: 'left' | 'right') => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(320, el.clientWidth * 0.8);
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!authReady) return;
      if (!db || !user) {
        if (active) setLoading(false);
        return;
      }
      try {
        const q = query(collection(db, 'characters'), where('visible', '==', true));
        const snap = await getDocs(q);
        if (!active) return;
        const list: CharacterProfile[] = snap.docs
          .filter((docSnap) => docSnap.data()?.featured === true)
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              key: `custom_${docSnap.id}`,
              customId: docSnap.id,
              name: String(d.name || ''),
              nativeName: d.nativeName || null,
              animeTitle: d.animeTitle || null,
              role: d.role || 'Main',
              imageUrl: String(d.imageUrl || ''),
              visible: true,
              featured: true,
              createdAt: Number(d.createdAt) || Date.now(),
              updatedAt: Number(d.updatedAt) || Date.now(),
            };
          });
        setCharacters(list);
      } catch (err) {
        logFirestoreError(err, OperationType.LIST, 'characters');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [authReady, user?.uid]);

  if (!loading && characters.length === 0) return null;

  return (
    <section className="kuro-content-auto space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 shrink-0 text-violet-600 dark:text-violet-400" />
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl text-balance">
              Featured Anime Characters
            </h2>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Explore legendary protagonists, villains, and fan favorites
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!loading && characters.length > 0 && (
            <div className="hidden md:flex items-center gap-1.5 mr-1">
              <button
                type="button"
                onClick={() => scrollRail('left')}
                aria-label="Scroll Featured Anime Characters left"
                className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollRail('right')}
                aria-label="Scroll Featured Anime Characters right"
                className="kuro-btn-glass flex h-9 w-9 items-center justify-center rounded-full"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <Link
            to="/characters"
            className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-200 whitespace-nowrap shrink-0"
          >
            <span>Character Database</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar pb-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="w-[148px] sm:w-[172px] md:w-[186px] lg:w-[198px] shrink-0 space-y-2.5">
              <div className="kuro-skeleton aspect-[3/4] w-full rounded-2xl" />
              <div className="kuro-skeleton h-3.5 w-4/5 rounded-full" />
              <div className="kuro-skeleton h-3 w-1/2 rounded-full" />
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={scrollerRef}
          {...momentumHandlers}
          className="flex gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory overscroll-x-contain no-scrollbar pb-2"
        >
          {characters.map((ch) => (
            <Link
              key={ch.key}
              to={`/characters/${encodeURIComponent(ch.key)}`}
              className="group w-[148px] sm:w-[172px] md:w-[186px] lg:w-[198px] shrink-0 snap-start flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 rounded-2xl"
            >
              <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#0b0c14] ring-1 ring-slate-200/80 dark:ring-white/[0.08] shadow-[0_10px_24px_-12px_rgba(15,23,42,0.18)] dark:shadow-[0_14px_32px_-14px_rgba(0,0,0,0.9)] transition-[transform,box-shadow,ring-color] duration-300 ease-out group-hover:-translate-y-1 group-hover:ring-violet-400/55 group-hover:shadow-[0_18px_36px_-14px_rgba(124,58,237,0.28)] dark:group-hover:shadow-[0_22px_44px_-14px_rgba(0,0,0,0.95),0_0_24px_-8px_rgba(168,85,247,0.4)] group-active:scale-[0.98]">
                <AnimeImage
                  src={ch.imageUrl}
                  alt={ch.name}
                  className="h-full w-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.06]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#040409]/88 via-transparent to-transparent opacity-90" />
                <div className="pointer-events-none absolute inset-0 rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]" />
                <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-lg border border-white/15 bg-[#040409]/85 px-2 py-0.5 text-[10px] font-semibold text-slate-100">
                  {ch.role}
                </span>
              </div>
              <div className="pt-2.5 px-0.5 min-w-0">
                <p className="truncate text-[13px] sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors">
                  {ch.name}
                </p>
                <p className="truncate text-[11px] sm:text-xs text-slate-600 dark:text-slate-400">
                  {ch.animeTitle || 'Anime Character'}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
};

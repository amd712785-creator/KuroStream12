import React, { useState } from 'react';
import { Crown, Sparkles, Check, Lock } from 'lucide-react';
import { PROFILE_FRAMES, type ProfileFrameId } from '@/src/types/frames';
import { AvatarWithFrame } from '@/src/components/AvatarWithFrame';
import { useAuth } from '@/src/context/AuthContext';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '@/src/lib/firebase';
import { syncAuthorCommunityProfiles } from '@/src/services/communityService';

interface ProfileFramesSectionProps {
  currentFrame: ProfileFrameId;
  userXp: number;
  userLevel: number;
  totalEpisodes: number;
  streakCurrent: number;
  watchedAnimeCount: number;
  onFrameChanged: (frameId: ProfileFrameId) => void;
}

export const ProfileFramesSection: React.FC<ProfileFramesSectionProps> = ({
  currentFrame,
  userXp,
  userLevel,
  totalEpisodes,
  streakCurrent,
  watchedAnimeCount,
  onFrameChanged,
}) => {
  const { user, isAdmin, preferences } = useAuth();
  const [equippingId, setEquippingId] = useState<ProfileFrameId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isFrameUnlocked = (frameId: ProfileFrameId): boolean => {
    if (isAdmin) return true;
    if (frameId === 'none') return true;
    if (frameId === 'purple_neon') return userLevel >= 3 || userXp >= 100;
    if (frameId === 'gold_vip') return userLevel >= 10 || userXp >= 1000;
    if (frameId === 'red_shadow') return streakCurrent >= 7;
    if (frameId === 'blue_galaxy') return watchedAnimeCount >= 5;
    if (frameId === 'demon_aura') return totalEpisodes >= 50;
    if (frameId === 'legendary_flame') return userLevel >= 25 || userXp >= 5000;
    if (frameId === 'anime_master') return totalEpisodes >= 250;
    if (frameId === 'royal_crown') return streakCurrent >= 30;
    return false;
  };

  const handleEquip = async (frameId: ProfileFrameId) => {
    if (!user || !db) return;
    const unlocked = isFrameUnlocked(frameId);
    if (!unlocked) {
      setNotice('Complete the unlock requirement for this frame first!');
      return;
    }

    setEquippingId(frameId);
    setNotice(null);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        equippedFrame: frameId,
        updatedAt: serverTimestamp(),
      });
      onFrameChanged(frameId);
      void syncAuthorCommunityProfiles(user.uid, { authorFrame: frameId });
      setNotice('Profile frame updated successfully!');
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      setNotice('Failed to update profile frame.');
    } finally {
      setEquippingId(null);
    }
  };

  return (
    <div className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Crown className="w-5 h-5 sm:w-6 sm:h-6 text-amber-500 dark:text-amber-400 shrink-0" />
            <span>Anime Profile Frames Collection</span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            Equip glowing anime aura borders around your avatar.
          </p>
        </div>
        {isAdmin && (
          <span className="kuro-liquid-pill px-3.5 py-1 border-amber-400/40 text-amber-700 dark:text-amber-200 text-xs font-bold rounded-full whitespace-nowrap shrink-0">
            Admin VIP Access
          </span>
        )}
      </div>

      {notice && (
        <div className="px-4 py-3 bg-purple-50 dark:bg-purple-500/15 border border-purple-300 dark:border-purple-400/40 text-purple-800 dark:text-purple-200 text-xs sm:text-sm font-medium rounded-2xl">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {PROFILE_FRAMES.map((frame) => {
          const unlocked = isFrameUnlocked(frame.id);
          const isEquipped = currentFrame === frame.id;

          return (
            <div
              key={frame.id}
              className={`kuro-card-glass-rim relative rounded-3xl p-5 flex flex-col items-center text-center transition-all duration-300 ${
                isEquipped
                  ? 'border-purple-500/70 dark:border-purple-400/70 shadow-[0_0_24px_rgba(168,85,247,0.22)] dark:shadow-[0_0_24px_rgba(168,85,247,0.35)]'
                  : unlocked
                  ? ''
                  : 'opacity-75'
              }`}
            >
              <div className="mb-4 pt-2">
                <AvatarWithFrame
                  src={preferences.photoURL || user?.photoURL || ''}
                  alt={frame.name}
                  frameId={frame.id}
                  size="lg"
                />
              </div>

              <h4 className="font-bold text-slate-900 dark:text-white text-base mb-1">{frame.name}</h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 mb-4 line-clamp-2">{frame.description}</p>

              <div className="mt-auto w-full space-y-2.5">
                {!unlocked && (
                  <div className="flex items-center justify-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 py-1.5 px-2.5 rounded-full border border-amber-300 dark:border-amber-400/25">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{frame.unlockRequirement}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleEquip(frame.id)}
                  disabled={!unlocked || equippingId === frame.id}
                  className={`w-full min-h-[42px] py-2 px-4 rounded-full font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
                    isEquipped
                      ? 'kuro-btn-primary text-white'
                      : unlocked
                      ? 'kuro-btn-glass'
                      : 'border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-white/[0.03] text-slate-400 dark:text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {isEquipped ? (
                    <>
                      <Check className="w-4 h-4" /> Equipped
                    </>
                  ) : unlocked ? (
                    <>
                      <Sparkles className="w-4 h-4 text-amber-500 dark:text-amber-300" /> Equip Frame
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" /> Locked
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

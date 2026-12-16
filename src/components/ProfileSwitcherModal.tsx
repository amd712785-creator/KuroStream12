import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  Baby,
  Check,
  Crown,
  Edit3,
  Image as ImageIcon,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { ASSETS } from '@/src/config/env';
import { useAuth } from '@/src/context/AuthContext';
import type { UserProfileSlot } from '@/src/types/anime';

const AvatarGalleryModal = lazy(() =>
  import('@/src/components/AvatarGalleryModal').then((m) => ({
    default: m.AvatarGalleryModal,
  }))
);

interface ProfileSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PRESET_AVATARS: Array<{ label: string; url: string }> = [
  { label: 'Classic', url: ASSETS.defaultAvatar },
  { label: 'CINEFLIX', url: ASSETS.officialLogo },
  {
    label: 'Gojo',
    url: 'https://s4.anilist.co/file/anilistcdn/character/large/b127691-Um2vR8p0V5dH.png',
  },
  {
    label: 'Luffy',
    url: 'https://s4.anilist.co/file/anilistcdn/character/large/b40-MN2M2y3hS7a6.png',
  },
  {
    label: 'Tanjiro',
    url: 'https://s4.anilist.co/file/anilistcdn/character/large/b126156-fB8K6dP7X6s7.png',
  },
  {
    label: 'Anya',
    url: 'https://s4.anilist.co/file/anilistcdn/character/large/b138102-aA4G2u12t61a.png',
  },
];

type Mode = 'list' | 'create' | 'edit';

export const ProfileSwitcherModal: React.FC<ProfileSwitcherModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    user,
    profiles,
    activeProfile,
    switchProfile,
    createProfile,
    updateProfileSlot,
    deleteProfileSlot,
    openAuthModal,
  } = useAuth();

  const [mode, setMode] = useState<Mode>('list');
  const [editingProfile, setEditingProfile] = useState<UserProfileSlot | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [avatarInput, setAvatarInput] = useState(ASSETS.defaultAvatar);
  const [isKidsInput, setIsKidsInput] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showAvatarGallery, setShowAvatarGallery] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setMode('list');
    setEditingProfile(null);
    setConfirmDeleteId(null);
    setError(null);
    setBusy(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy && !showAvatarGallery) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, busy, showAvatarGallery, onClose]);

  const startCreate = () => {
    if (!user || !user.emailVerified) {
      onClose();
      openAuthModal();
      return;
    }
    setError(null);
    setConfirmDeleteId(null);
    setNameInput('');
    setAvatarInput(ASSETS.defaultAvatar);
    setIsKidsInput(false);
    setEditingProfile(null);
    setMode('create');
  };

  const startEdit = (profile: UserProfileSlot) => {
    if (!user || !user.emailVerified) {
      onClose();
      openAuthModal();
      return;
    }
    setError(null);
    setConfirmDeleteId(null);
    setEditingProfile(profile);
    setNameInput(profile.name);
    setAvatarInput(profile.avatarUrl || ASSETS.defaultAvatar);
    setIsKidsInput(profile.isKids);
    setMode('edit');
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (trimmed.length < 2 || trimmed.length > 40) {
      setError('Profile name must be between 2 and 40 characters.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (mode === 'create') {
        await createProfile({
          name: trimmed,
          avatarUrl: avatarInput,
          isKids: isKidsInput,
        });
        setMode('list');
        onClose();
      } else if (mode === 'edit' && editingProfile) {
        await updateProfileSlot(editingProfile.id, {
          name: trimmed,
          avatarUrl: avatarInput,
          ...(editingProfile.isPrimary ? {} : { isKids: isKidsInput }),
        });
        setMode('list');
        setEditingProfile(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (profileId: string) => {
    setBusy(true);
    setError(null);
    try {
      await deleteProfileSlot(profileId);
      setConfirmDeleteId(null);
      setMode('list');
      setEditingProfile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete profile.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickFromGallery = async (url: string) => {
    setAvatarInput(url);
  };

  const canAddMore = profiles.length < 5;

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="profile-switcher-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget && !busy) onClose();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cineflix-profiles-title"
          >
            <motion.div
              key="profile-switcher-card"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[28px] border border-red-500/30 bg-[#050507] shadow-[0_30px_90px_-15px_rgba(0,0,0,0.98),0_0_45px_-18px_rgba(239,68,68,0.45)]"
            >
              {/* Top Specular Red Accent */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_at_top,rgba(239,68,68,0.2),transparent_70%)]"
              />

              {/* Header */}
              <div className="relative flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-red-500/45 bg-black">
                    <img
                      src={ASSETS.officialLogo}
                      alt="CINEFLIX"
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="cineflix-profiles-title"
                      className="font-display text-base sm:text-lg font-black text-white truncate"
                    >
                      {mode === 'create'
                        ? 'Create Viewer Profile'
                        : mode === 'edit'
                          ? `Edit ${editingProfile?.name || 'Profile'}`
                          : 'Who is Watching?'}
                    </h2>
                    <p className="text-[11px] text-slate-400 truncate">
                      {mode === 'list'
                        ? 'Each profile keeps its own Watchlist, Favorites & Continue Watching'
                        : 'Customize profile name, avatar, and Kids Mode safety'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => (mode !== 'list' ? setMode('list') : onClose())}
                  disabled={busy}
                  aria-label="Close"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-white hover:bg-white/10 transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Body */}
              <div className="relative overflow-y-auto p-5 space-y-4">
                {error && (
                  <div className="rounded-2xl border border-red-500/40 bg-red-500/15 px-3.5 py-2.5 text-xs font-medium text-red-200">
                    {error}
                  </div>
                )}

                {mode === 'list' ? (
                  <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {profiles.map((slot) => {
                        const isActive = slot.id === activeProfile.id;
                        return (
                          <div
                            key={slot.id}
                            className={`group relative flex flex-col items-center rounded-2xl border p-3.5 text-center transition-all ${
                              isActive
                                ? 'border-red-500 bg-red-500/12 shadow-[0_0_24px_-8px_rgba(239,68,68,0.65)]'
                                : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
                            }`}
                          >
                            {user && user.emailVerified && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startEdit(slot);
                                }}
                                aria-label={`Edit ${slot.name}`}
                                className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/75 text-slate-300 hover:border-red-400/60 hover:text-white transition-colors"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                switchProfile(slot.id);
                                onClose();
                              }}
                              className="flex w-full flex-col items-center focus-visible:outline-none"
                            >
                              <div
                                className={`relative h-16 w-16 overflow-hidden rounded-full border-2 bg-black ${
                                  isActive
                                    ? 'border-red-500 ring-2 ring-red-500/40'
                                    : 'border-white/20 group-hover:border-white/50'
                                }`}
                              >
                                <AnimeImage
                                  src={slot.avatarUrl}
                                  alt={slot.name}
                                  variant="avatar"
                                  className="h-full w-full object-cover object-top"
                                />
                                {isActive && (
                                  <span className="absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white ring-2 ring-[#050507]">
                                    <Check className="h-3 w-3" />
                                  </span>
                                )}
                              </div>

                              <p className="mt-2.5 w-full truncate text-xs sm:text-sm font-bold text-white">
                                {slot.name}
                              </p>

                              <div className="mt-1 flex items-center justify-center gap-1">
                                {slot.isPrimary && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                                    <Crown className="h-2.5 w-2.5 text-amber-400" />
                                    Primary
                                  </span>
                                )}
                                {slot.isKids && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 border border-red-500/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-300">
                                    <ShieldCheck className="h-2.5 w-2.5" />
                                    Kids
                                  </span>
                                )}
                                {!slot.isPrimary && !slot.isKids && (
                                  <span className="text-[10px] text-slate-400">
                                    {isActive ? 'Active' : 'Tap to switch'}
                                  </span>
                                )}
                              </div>
                            </button>
                          </div>
                        );
                      })}

                      {canAddMore && (
                        <button
                          type="button"
                          onClick={startCreate}
                          className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[0.02] p-3.5 text-center text-slate-300 hover:border-red-500/60 hover:bg-red-500/10 hover:text-white transition-all min-h-[136px]"
                        >
                          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/[0.06]">
                            <Plus className="h-5 w-5 text-red-400" />
                          </span>
                          <span className="mt-2.5 text-xs font-bold">Add Profile</span>
                          <span className="mt-0.5 text-[10px] text-slate-400">
                            {profiles.length} / 5 used
                          </span>
                        </button>
                      )}
                    </div>

                    {!user && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-slate-300">
                        <span className="inline-flex items-center gap-2">
                          <Users className="h-4 w-4 text-red-400" />
                          Sign in to create multiple synced profiles and Kids Mode.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            openAuthModal();
                          }}
                          className="kuro-crimson-cta rounded-full px-3.5 py-1.5 text-xs font-bold"
                        >
                          Sign In
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <form onSubmit={handleSaveForm} className="space-y-4">
                    {/* Avatar Preview & Gallery Trigger */}
                    <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 border-red-500/70 bg-black">
                        <AnimeImage
                          src={avatarInput}
                          alt={nameInput || 'Profile'}
                          variant="avatar"
                          className="h-full w-full object-cover object-top"
                        />
                      </div>
                      <div className="flex-1 text-center sm:text-left space-y-2">
                        <p className="text-xs font-semibold text-white">Choose Profile Avatar</p>
                        <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                          {PRESET_AVATARS.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => setAvatarInput(preset.url)}
                              title={preset.label}
                              className={`h-9 w-9 overflow-hidden rounded-full border transition-transform hover:scale-105 ${
                                avatarInput === preset.url
                                  ? 'border-red-500 ring-2 ring-red-500/50'
                                  : 'border-white/20 opacity-80 hover:opacity-100'
                              }`}
                            >
                              <AnimeImage
                                src={preset.url}
                                alt={preset.label}
                                variant="avatar"
                                className="h-full w-full object-cover object-top"
                              />
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setShowAvatarGallery(true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-3 text-[11px] font-semibold text-white hover:border-red-400/60"
                          >
                            <ImageIcon className="h-3.5 w-3.5 text-red-400" />
                            <span>More Avatars</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Profile Name */}
                    <div>
                      <label
                        htmlFor="cineflix-profile-name-input"
                        className="block text-xs font-semibold text-slate-300 mb-1.5"
                      >
                        Profile Name (2–40 chars)
                      </label>
                      <input
                        id="cineflix-profile-name-input"
                        type="text"
                        maxLength={40}
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder={isKidsInput ? 'e.g. Kids, Little Brother' : 'e.g. Rifat, Anime Fan'}
                        className="kuro-liquid-input h-11 w-full rounded-full px-4 text-sm text-white"
                        autoFocus
                      />
                    </div>

                    {/* Kids Profile Toggle (for secondary profiles) */}
                    {(!editingProfile || !editingProfile.isPrimary) && (
                      <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-400 border border-red-500/30">
                            <Baby className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white">Kids Profile</p>
                            <p className="text-[11px] text-slate-400">
                              Filters out 18+ and mature content while keeping Watchlist &amp; History separate.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isKidsInput}
                          onClick={() => setIsKidsInput((v) => !v)}
                          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                            isKidsInput ? 'bg-red-600' : 'bg-white/15'
                          }`}
                        >
                          <span
                            className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                              isKidsInput ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                      {mode === 'edit' && editingProfile && !editingProfile.isPrimary ? (
                        confirmDeleteId === editingProfile.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDelete(editingProfile.id)}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-red-600 px-3.5 text-xs font-bold text-white hover:bg-red-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Confirm Delete</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-full border border-white/15 px-3 py-2 text-xs text-slate-300"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(editingProfile.id)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-red-500/35 bg-red-500/10 px-3.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setMode('list')}
                          className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.06]"
                        >
                          Back
                        </button>
                      )}

                      <div className="flex items-center gap-2">
                        {mode === 'edit' && editingProfile && !editingProfile.isPrimary && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setMode('list')}
                            className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.06]"
                          >
                            Back
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={busy}
                          className="kuro-crimson-cta inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 text-xs font-bold text-white disabled:opacity-60"
                        >
                          {busy ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>Saving...</span>
                            </>
                          ) : mode === 'create' ? (
                            <>
                              <UserPlus className="h-4 w-4" />
                              <span>Create Profile</span>
                            </>
                          ) : (
                            <>
                              <Check className="h-4 w-4" />
                              <span>Save Changes</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {showAvatarGallery && (
        <Suspense fallback={null}>
          <AvatarGalleryModal
            isOpen={showAvatarGallery}
            currentAvatarUrl={avatarInput}
            displayName={nameInput || 'Profile'}
            onClose={() => setShowAvatarGallery(false)}
            onSave={handlePickFromGallery}
          />
        </Suspense>
      )}
    </MotionConfig>
  );
};

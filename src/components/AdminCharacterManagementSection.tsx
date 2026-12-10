import React, { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Edit,
  Sparkles,
  Check,
  Loader2,
  Image as ImageIcon,
  Eye,
  EyeOff,
  Star,
} from 'lucide-react';
import { AnimeImage } from '@/src/components/AnimeImage';
import { db, formatFirestoreUiError, logFirestoreError, OperationType } from '@/src/lib/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { saveAdminCharacter, deleteAdminCharacter } from '@/src/services/characterDatabaseService';
import { uploadUserProfileMedia } from '@/src/services/userMediaService';
import { useAuth } from '@/src/context/AuthContext';
import type { CharacterProfile, CharacterRole } from '@/src/types/anime';

export const AdminCharacterManagementSection: React.FC = () => {
  const { user } = useAuth();
  const [characters, setCharacters] = useState<CharacterProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingChar, setEditingChar] = useState<CharacterProfile | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Form states
  const [formName, setFormName] = useState('');
  const [formNativeName, setFormNativeName] = useState('');
  const [formAnimeTitle, setFormAnimeTitle] = useState('');
  const [formRole, setFormRole] = useState<CharacterRole>('Main');
  const [formDescription, setFormDescription] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formBannerUrl, setFormBannerUrl] = useState('');
  const [formVisible, setFormVisible] = useState(true);
  const [formFeatured, setFormFeatured] = useState(false);

  const loadCharacters = async () => {
    if (!db) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'characters'));
      const list: CharacterProfile[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          key: `custom_${d.id}`,
          customId: d.id,
          name: String(data.name || ''),
          nativeName: data.nativeName || null,
          animeTitle: data.animeTitle || null,
          role: (data.role as CharacterRole) || 'Main',
          description: data.description || null,
          imageUrl: String(data.portraitUrl || data.imageUrl || ''),
          bannerUrl: data.bannerUrl || null,
          visible: Boolean(data.visible !== false),
          featured: Boolean(data.featured),
          createdAt: Number(data.createdAt) || Date.now(),
          updatedAt: Number(data.updatedAt) || Date.now(),
        };
      });
      setCharacters(list);
    } catch (err) {
      logFirestoreError(err, OperationType.LIST, 'characters');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCharacters();
  }, []);

  const openCreateModal = () => {
    setFeedback(null);
    setEditingChar(null);
    setFormName('');
    setFormNativeName('');
    setFormAnimeTitle('');
    setFormRole('Main');
    setFormDescription('');
    setFormImageUrl('');
    setFormBannerUrl('');
    setFormVisible(true);
    setFormFeatured(false);
    setIsCreating(true);
  };

  const openEditModal = (ch: CharacterProfile) => {
    setFeedback(null);
    setEditingChar(ch);
    setFormName(ch.name);
    setFormNativeName(ch.nativeName || '');
    setFormAnimeTitle(ch.animeTitle || '');
    setFormRole(ch.role);
    setFormDescription(ch.description || '');
    setFormImageUrl(ch.imageUrl);
    setFormBannerUrl(ch.bannerUrl || '');
    setFormVisible(ch.visible);
    setFormFeatured(ch.featured);
    setIsCreating(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, isBanner = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setFeedback(null);
    try {
      const kind = isBanner ? 'character_banner' : 'character_portrait';
      const uploadResult = await uploadUserProfileMedia(file, kind);
      if (isBanner) {
        setFormBannerUrl(uploadResult.imageUrl);
      } else {
        setFormImageUrl(uploadResult.imageUrl);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to upload image.',
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formImageUrl.trim()) {
      setFeedback({
        type: 'error',
        text: 'Character Name and Portrait Image URL are required.',
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await saveAdminCharacter(
        editingChar?.customId || null,
        {
          name: formName.trim(),
          nativeName: formNativeName.trim() || undefined,
          animeTitle: formAnimeTitle.trim() || undefined,
          role: formRole,
          description: formDescription.trim() || undefined,
          imageUrl: formImageUrl.trim(),
          bannerUrl: formBannerUrl.trim() || undefined,
          visible: formVisible,
          featured: formFeatured,
        },
        user?.uid || 'admin'
      );
      setIsCreating(false);
      setFeedback({
        type: 'success',
        text: editingChar ? 'Character updated successfully.' : 'Character created successfully.',
      });
      await loadCharacters();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: formatFirestoreUiError(err, 'Failed to save character.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (customId?: string | null) => {
    if (!customId) return;
    setFeedback(null);
    try {
      await deleteAdminCharacter(customId);
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', text: 'Character removed from database.' });
      await loadCharacters();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: formatFirestoreUiError(err, 'Failed to delete character.'),
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white text-balance">Character Database Management</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">Add, edit, and feature characters in Firebase.</p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="kuro-btn-primary inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-white"
        >
          <Plus className="h-4 w-4" />
          <span>Add Character</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === 'error'
              ? 'border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-200'
              : 'border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="kuro-btn-glass rounded-full px-3 py-1 text-[11px]"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="kuro-card-glass-rim rounded-3xl p-4 flex gap-4 items-center">
              <div className="kuro-skeleton h-16 w-14 rounded-2xl shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="kuro-skeleton h-4 w-2/3 rounded-full" />
                <div className="kuro-skeleton h-3 w-1/2 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ) : characters.length === 0 ? (
        <div className="kuro-liquid-glass rounded-[28px] p-8 text-center text-slate-600 dark:text-slate-400 text-sm">
          No custom characters added yet. Click &ldquo;Add Character&rdquo; to create one.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {characters.map((ch) => (
            <div key={ch.key} className="kuro-card-glass-rim rounded-3xl p-4 flex gap-4 items-center">
              <AnimeImage
                src={ch.imageUrl}
                alt={ch.name}
                className="h-16 w-14 rounded-2xl object-cover shrink-0 border border-slate-200 dark:border-white/[0.1]"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{ch.name}</p>
                  {ch.featured && (
                    <span className="kuro-liquid-pill rounded-full border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 shrink-0">
                      Featured
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-slate-600 dark:text-slate-400">
                  {[ch.animeTitle, ch.role].filter(Boolean).join(' · ')}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(ch)}
                    className="kuro-btn-glass inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-purple-700 dark:text-purple-200"
                  >
                    <Edit className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  {confirmDeleteId === ch.customId ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDelete(ch.customId)}
                        className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center rounded-full border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/20 px-3 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-500/30"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="kuro-btn-glass inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center rounded-full px-3 py-1 text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => ch.customId && setConfirmDeleteId(ch.customId)}
                      aria-label="Delete character"
                      className="kuro-btn-glass inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full p-1.5 text-rose-600 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isCreating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="kuro-liquid-sheet max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[28px] p-6 sm:p-8 space-y-6">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white text-balance">
              {editingChar ? 'Edit Character' : 'Add New Character'}
            </h3>

            {feedback?.type === 'error' && (
              <div className="rounded-2xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200">
                {feedback.text}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Character Name *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Sung Jin-Woo"
                  className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Japanese / Native Name</label>
                <input
                  type="text"
                  value={formNativeName}
                  onChange={(e) => setFormNativeName(e.target.value)}
                  placeholder="e.g. 成振宇"
                  className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Anime Title</label>
                  <input
                    type="text"
                    value={formAnimeTitle}
                    onChange={(e) => setFormAnimeTitle(e.target.value)}
                    placeholder="e.g. Solo Leveling"
                    className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Character Role</label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as CharacterRole)}
                    className="kuro-liquid-input h-11 w-full rounded-2xl px-3.5 text-sm"
                  >
                    <option value="Main" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">Main</option>
                    <option value="Supporting" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">Supporting</option>
                    <option value="Villain" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">Villain</option>
                    <option value="Background" className="bg-white text-slate-900 dark:bg-[#080910] dark:text-slate-100">Background</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Portrait Image URL *</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    required
                    value={formImageUrl}
                    onChange={(e) => setFormImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="kuro-liquid-input h-11 flex-1 rounded-2xl px-3.5 text-sm"
                  />
                  <label className="kuro-btn-glass inline-flex min-h-[44px] shrink-0 whitespace-nowrap cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-semibold">
                    <ImageIcon className="h-4 w-4" />
                    <span>{uploadingImage ? 'Uploading...' : 'Upload'}</span>
                    <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, false)} className="hidden" />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Banner Image URL</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={formBannerUrl}
                    onChange={(e) => setFormBannerUrl(e.target.value)}
                    placeholder="https://..."
                    className="kuro-liquid-input h-11 flex-1 rounded-2xl px-3.5 text-sm"
                  />
                  <label className="kuro-btn-glass inline-flex min-h-[44px] shrink-0 whitespace-nowrap cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-semibold">
                    <ImageIcon className="h-4 w-4" />
                    <span>Upload</span>
                    <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, true)} className="hidden" />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Biography</label>
                <textarea
                  rows={4}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Character biography and backstory..."
                  className="kuro-liquid-input w-full rounded-2xl p-3.5 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formVisible}
                    onChange={(e) => setFormVisible(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-white/20 bg-white dark:bg-black accent-purple-600 dark:accent-purple-500 focus:ring-0"
                  />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200">Visible in Database</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formFeatured}
                    onChange={(e) => setFormFeatured(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-white/20 bg-white dark:bg-black accent-purple-600 dark:accent-purple-500 focus:ring-0"
                  />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200">Feature on Home Page</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="kuro-btn-glass min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-5 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="kuro-btn-primary inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-2 rounded-full px-6 py-2 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin text-white" />}
                  <span>Save Character</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

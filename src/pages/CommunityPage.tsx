import React, { useEffect, useState } from 'react';
import { MessageSquare, Heart, Flag, Trash2, Send, Image as ImageIcon, Sparkles, Shield, AlertTriangle } from 'lucide-react';
import {
  collection,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from '@/src/lib/firebase';
import { useAuth } from '@/src/context/AuthContext';
import { AvatarWithFrame } from '@/src/components/AvatarWithFrame';
import { resolveMediaDisplayUrl } from '@/src/services/imageCacheService';
import type { ProfileFrameId } from '@/src/types/frames';
import {
  createCommunityPost,
  toggleLikePost,
  reportCommunityPost,
  deleteCommunityPost,
  addCommunityComment,
  deleteCommunityComment,
  type CommunityPost,
  type CommunityComment,
} from '@/src/services/communityService';

export const CommunityPage: React.FC = () => {
  const { user, isAdmin, preferences } = useAuth();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'latest' | 'popular' | 'reported'>('latest');

  const [newContent, setNewContent] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [showImageInput, setShowImageInput] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);

  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<string, CommunityComment[]>>({});
  const [commentInput, setCommentInput] = useState('');

  useEffect(() => {
    if (!db) {
      setLoading(false);
      return;
    }
    const q = query(collection(db, 'community_posts'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: CommunityPost[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            authorUid: d.authorUid || '',
            authorName: d.authorName || 'Anime Fan',
            authorAvatar: d.authorAvatar || '',
            authorFrame: (d.authorFrame as ProfileFrameId) || 'none',
            content: d.content || '',
            imageUrl: d.imageUrl || '',
            likesCount: typeof d.likesCount === 'number' ? d.likesCount : 0,
            likedBy: Array.isArray(d.likedBy) ? d.likedBy : [],
            commentsCount: typeof d.commentsCount === 'number' ? d.commentsCount : 0,
            reported: Boolean(d.reported),
            reportsCount: typeof d.reportsCount === 'number' ? d.reportsCount : 0,
            createdAt: d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now(),
            updatedAt: d.updatedAt?.toMillis ? d.updatedAt.toMillis() : Date.now(),
          });
        });
        setPosts(list);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!db || !expandedPostId) return;
    const q = query(collection(db, 'community_posts', expandedPostId, 'comments'), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(q, (snapshot) => {
      const list: CommunityComment[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({
          id: docSnap.id,
          postId: expandedPostId,
          authorUid: d.authorUid || '',
          authorName: d.authorName || 'Viewer',
          authorAvatar: d.authorAvatar || '',
          authorFrame: (d.authorFrame as ProfileFrameId) || 'none',
          content: d.content || '',
          createdAt: d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now(),
        });
      });
      setCommentsMap((prev) => ({ ...prev, [expandedPostId]: list }));
    });
    return () => unsub();
  }, [expandedPostId]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newContent.trim()) return;
    setSubmitting(true);
    setCommunityError(null);
    const createdId = await createCommunityPost(
      user.uid,
      preferences.displayName || user.displayName || 'Anime Fan',
      preferences.photoURL || user.photoURL || '',
      preferences.equippedFrame,
      newContent.trim(),
      newImageUrl.trim() || undefined
    );
    if (!createdId) {
      setCommunityError('Unable to publish post right now. Please try again.');
      setSubmitting(false);
      return;
    }
    setNewContent('');
    setNewImageUrl('');
    setShowImageInput(false);
    setSubmitting(false);
  };

  const handleAddComment = async (postId: string) => {
    if (!user || !commentInput.trim()) return;
    setCommunityError(null);
    const commentId = await addCommunityComment(
      postId,
      user.uid,
      preferences.displayName || user.displayName || 'Viewer',
      preferences.photoURL || user.photoURL || '',
      preferences.equippedFrame,
      commentInput.trim()
    );
    if (!commentId) {
      setCommunityError('Unable to add comment right now. Please try again.');
      return;
    }
    setCommentInput('');
  };

  const filteredPosts = posts.filter((p) => {
    if (activeTab === 'popular') return p.likesCount >= 3 || p.commentsCount >= 2;
    if (activeTab === 'reported') return p.reported || p.reportsCount > 0;
    return true;
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="kuro-liquid-sheet rounded-[28px] p-5 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full kuro-liquid-pill px-3 py-1 text-[11px] font-semibold text-purple-700 dark:text-purple-200">
            <Sparkles className="h-3.5 w-3.5 text-pink-600 dark:text-pink-300" />
            <span>KuroStream Lounge</span>
          </div>
          <h1 className="font-display text-balance text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
            <MessageSquare className="w-7 h-7 sm:w-8 sm:h-8 text-purple-600 dark:text-purple-400 shrink-0" />
            <span>Anime Community</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1.5">
            Connect with anime fans worldwide, share favorite moments, and join live discussions.
          </p>
        </div>

        <div className="kuro-segment-track flex items-center gap-1.5 p-1.5 rounded-full self-stretch sm:self-auto overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('latest')}
            className={`min-h-[42px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'latest' ? 'kuro-segment-active' : 'kuro-segment-idle'
            }`}
          >
            Latest Feed
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('popular')}
            className={`min-h-[42px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'popular' ? 'kuro-segment-active' : 'kuro-segment-idle'
            }`}
          >
            Trending
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('reported')}
              className={`min-h-[42px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 ${
                activeTab === 'reported'
                  ? 'bg-rose-600/90 border border-rose-300/40 text-white shadow-lg shadow-rose-950/50'
                  : 'text-rose-600 dark:text-rose-300 hover:bg-rose-500/10'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" /> Moderation
            </button>
          )}
        </div>
      </div>

      {user ? (
        <form onSubmit={handleCreatePost} className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3.5 sm:gap-4">
            <AvatarWithFrame
              src={preferences.photoURL || user.photoURL || ''}
              alt="Avatar"
              frameId={preferences.equippedFrame}
              size="md"
            />
            <div className="flex-1 min-w-0 space-y-3">
              <textarea
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Share your thoughts on recent anime episodes, recommendations, or art..."
                rows={3}
                className="kuro-liquid-input w-full rounded-2xl p-4 text-sm resize-none"
              />

              {showImageInput && (
                <input
                  type="url"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  placeholder="Paste Image URL (optional)"
                  className="kuro-liquid-input w-full rounded-full px-4 py-2.5 text-xs"
                />
              )}

              {communityError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-300">{communityError}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowImageInput(!showImageInput)}
                  className="kuro-btn-glass min-h-[42px] flex items-center gap-2 text-xs font-semibold text-purple-700 dark:text-purple-200 px-4 py-2 rounded-full whitespace-nowrap shrink-0"
                >
                  <ImageIcon className="w-4 h-4 text-purple-600 dark:text-purple-300" />
                  <span>{showImageInput ? 'Hide Image Link' : 'Attach Image'}</span>
                </button>

                <button
                  type="submit"
                  disabled={submitting || !newContent.trim()}
                  className="kuro-btn-primary min-h-[44px] py-2 px-6 rounded-full font-bold text-sm flex items-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Posting...' : 'Publish Post'}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        <div className="kuro-liquid-glass rounded-[28px] p-6 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">Sign in with Google or Email to create posts and join community discussions.</p>
        </div>
      )}

      <div className="space-y-5">
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="kuro-skeleton h-40 rounded-[28px] border border-slate-200 dark:border-white/[0.08]" />
            ))}
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="kuro-liquid-glass rounded-[28px] p-12 text-center space-y-3">
            <Sparkles className="w-10 h-10 text-purple-600 dark:text-purple-400 mx-auto opacity-60" />
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">No community posts found</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">Be the first anime fan to share something amazing with the community!</p>
          </div>
        ) : (
          filteredPosts.map((post) => {
            const isOwner = user?.uid === post.authorUid;
            const liveAuthorAvatar = isOwner ? preferences.photoURL || post.authorAvatar : post.authorAvatar;
            const liveAuthorName = isOwner ? preferences.displayName || post.authorName : post.authorName;
            const liveAuthorFrame = isOwner ? preferences.equippedFrame || post.authorFrame : post.authorFrame;
            const hasLiked = user ? post.likedBy.includes(user.uid) : false;
            const isExpanded = expandedPostId === post.id;
            const postComments = commentsMap[post.id] || [];

            return (
              <article
                key={post.id}
                className="kuro-liquid-glass rounded-[28px] p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarWithFrame
                      src={liveAuthorAvatar}
                      alt={liveAuthorName}
                      frameId={liveAuthorFrame}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 dark:text-white text-sm flex flex-wrap items-center gap-2">
                        <span className="truncate">{liveAuthorName}</span>
                        {post.authorUid === 'qylW0QA3XvZr3rBVZM8f6uHCELe2' && (
                          <span className="px-2.5 py-0.5 bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/40 dark:border-amber-400/40 text-amber-800 dark:text-amber-200 text-[10px] font-bold rounded-full inline-flex items-center gap-1 shrink-0">
                            <Shield className="w-3 h-3" /> Admin
                          </span>
                        )}
                      </h4>
                      <span className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                        {new Date(post.createdAt).toLocaleDateString()} at {new Date(post.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isOwner && user && (
                      <button
                        type="button"
                        onClick={() => reportCommunityPost(post.id)}
                        title="Report Inappropriate"
                        aria-label="Report post"
                        className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-300"
                      >
                        <Flag className="w-4 h-4" />
                      </button>
                    )}
                    {(isOwner || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => deleteCommunityPost(post.id)}
                        title="Delete Post"
                        aria-label="Delete post"
                        className="kuro-btn-glass flex h-10 w-10 items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-slate-800 dark:text-slate-200 text-sm whitespace-pre-wrap leading-relaxed break-words">{post.content}</p>

                {post.imageUrl && (
                  <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-white/[0.1] max-h-96 bg-slate-100 dark:bg-black/50">
                    <img
                      src={resolveMediaDisplayUrl(post.imageUrl)}
                      alt="Post attachment"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="kuro-neon-divider" />

                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 dark:text-slate-300">
                  <button
                    type="button"
                    onClick={() => user && toggleLikePost(post.id, user.uid)}
                    className={`min-h-[44px] flex items-center gap-2 py-1.5 px-4 rounded-full transition-all whitespace-nowrap shrink-0 tabular-nums ${
                      hasLiked
                        ? 'bg-rose-500/15 dark:bg-rose-500/20 border border-rose-500/45 dark:border-rose-400/45 text-rose-700 dark:text-rose-300 font-bold shadow-[0_0_16px_-4px_rgba(244,63,94,0.3)] dark:shadow-[0_0_16px_-4px_rgba(244,63,94,0.45)]'
                        : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${hasLiked ? 'fill-rose-500 text-rose-500 dark:text-rose-400' : ''}`} />
                    <span>{post.likesCount} Likes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setExpandedPostId(isExpanded ? null : post.id)}
                    className={`min-h-[44px] flex items-center gap-2 py-1.5 px-4 rounded-full transition-all whitespace-nowrap shrink-0 tabular-nums ${
                      isExpanded ? 'kuro-btn-active' : 'kuro-btn-glass text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4 text-purple-600 dark:text-purple-300" />
                    <span>{post.commentsCount} Comments</span>
                  </button>

                  {post.reported && isAdmin && (
                    <span className="ml-auto px-3 py-1 bg-rose-500/15 dark:bg-rose-500/20 border border-rose-500/40 dark:border-rose-400/40 text-rose-700 dark:text-rose-200 text-[10px] font-bold rounded-full tabular-nums">
                      Reported ({post.reportsCount})
                    </span>
                  )}
                </div>

                {isExpanded && (
                  <div className="mt-4 pt-4 border-t border-slate-200 dark:border-white/[0.08] space-y-4">
                    <div className="space-y-2.5">
                      {postComments.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400 italic">No comments yet. Be the first to reply!</p>
                      ) : (
                        postComments.map((comment) => {
                          const isCommentOwner = user?.uid === comment.authorUid;
                          const commentAvatar = isCommentOwner
                            ? preferences.photoURL || comment.authorAvatar
                            : comment.authorAvatar;
                          const commentName = isCommentOwner
                            ? preferences.displayName || comment.authorName
                            : comment.authorName;
                          const commentFrame = isCommentOwner
                            ? preferences.equippedFrame || comment.authorFrame
                            : comment.authorFrame;
                          return (
                            <div key={comment.id} className="kuro-card-glass-rim rounded-2xl p-3.5 flex items-start gap-3">
                              <AvatarWithFrame
                                src={commentAvatar}
                                alt={commentName}
                                frameId={commentFrame}
                                size="sm"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900 dark:text-white text-xs truncate">{commentName}</span>
                                  <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                    {new Date(comment.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                </div>
                                <p className="text-slate-700 dark:text-slate-300 text-xs mt-1 break-words leading-relaxed">{comment.content}</p>
                              </div>
                              {(isCommentOwner || isAdmin) && (
                                <button
                                  type="button"
                                  onClick={() => deleteCommunityComment(post.id, comment.id)}
                                  aria-label="Delete comment"
                                  className="text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-white/[0.05] shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {user && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={commentInput}
                          onChange={(e) => setCommentInput(e.target.value)}
                          placeholder="Write a supportive reply..."
                          className="kuro-liquid-input flex-1 rounded-full px-4 py-2.5 text-xs min-h-[44px]"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddComment(post.id)}
                          disabled={!commentInput.trim()}
                          className="kuro-btn-primary min-h-[44px] px-5 py-2 rounded-full text-xs font-bold disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          Reply
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FlaskConical, Loader2, MessageSquare, RefreshCw, Send } from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { useAppLocale } from '@/src/services/i18nService';
import {
  listAllBetaFeedbackForAdmin,
  listAllSupportTicketsForAdmin,
  respondToSupportTicketAsAdmin,
  updateBetaFeedbackAsAdmin,
  type BetaFeedbackRecord,
  type BetaFeedbackStatus,
  type SupportTicketRecord,
  type SupportTicketStatus,
} from '@/src/services/supportAndLabsService';

export const AdminSupportLabsSection: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const { formatDateTime } = useAppLocale();

  const [subTab, setSubTab] = useState<'tickets' | 'beta'>('tickets');
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [feedback, setFeedback] = useState<BetaFeedbackRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<'all' | 'general' | 'bug' | 'playback'>('all');

  const [ticketDrafts, setTicketDrafts] = useState<
    Record<string, { status: SupportTicketStatus; response: string }>
  >({});
  const [feedbackDrafts, setFeedbackDrafts] = useState<
    Record<string, { status: BetaFeedbackStatus; note: string }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [tList, fList] = await Promise.all([
        listAllSupportTicketsForAdmin(),
        listAllBetaFeedbackForAdmin(),
      ]);
      setTickets(tList);
      setFeedback(fList);
      const tDraft: Record<string, { status: SupportTicketStatus; response: string }> = {};
      tList.forEach((t) => {
        tDraft[t.id] = { status: t.status, response: t.adminResponse || '' };
      });
      setTicketDrafts(tDraft);
      const fDraft: Record<string, { status: BetaFeedbackStatus; note: string }> = {};
      fList.forEach((f) => {
        fDraft[f.id] = { status: f.status, note: f.adminNote || '' };
      });
      setFeedbackDrafts(fDraft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load support & beta items.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveTicket = async (ticketId: string) => {
    if (!user) return;
    const draft = ticketDrafts[ticketId];
    if (!draft) return;
    setSavingId(ticketId);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await respondToSupportTicketAsAdmin({
        ticketId,
        adminUid: user.uid,
        status: draft.status,
        adminResponse: draft.response,
      });
      setStatusMsg('Support ticket updated.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update ticket.');
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveFeedback = async (feedbackId: string) => {
    const draft = feedbackDrafts[feedbackId];
    if (!draft) return;
    setSavingId(feedbackId);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await updateBetaFeedbackAsAdmin({
        feedbackId,
        status: draft.status,
        adminNote: draft.note,
      });
      setStatusMsg('Beta feedback updated.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update feedback.');
    } finally {
      setSavingId(null);
    }
  };

  const visibleTickets =
    filterType === 'all' ? tickets : tickets.filter((t) => t.type === filterType);

  return (
    <div className="space-y-5">
      <div className="kuro-liquid-glass flex flex-wrap items-center justify-between gap-3 rounded-[26px] p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('tickets')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-xs font-bold ${
              subTab === 'tickets' ? 'kuro-btn-active' : 'kuro-btn-glass'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Support Tickets ({tickets.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('beta')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-xs font-bold ${
              subTab === 'beta' ? 'kuro-btn-active' : 'kuro-btn-glass'
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            <span>Beta Feedback ({feedback.length})</span>
          </button>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={loadAll}
          className="kuro-btn-glass inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/12 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/12 px-4 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {subTab === 'tickets' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['all', 'general', 'bug', 'playback'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold uppercase ${
                  filterType === t ? 'kuro-btn-active' : 'kuro-btn-glass'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {visibleTickets.length === 0 ? (
            <div className="kuro-liquid-glass rounded-[26px] p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {loading ? 'Loading support tickets...' : 'No support tickets found.'}
            </div>
          ) : (
            <div className="space-y-3">
              {visibleTickets.map((tkt) => {
                const draft = ticketDrafts[tkt.id] || {
                  status: tkt.status,
                  response: tkt.adminResponse || '',
                };
                return (
                  <div
                    key={tkt.id}
                    className="kuro-liquid-glass rounded-[24px] p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {tkt.subject}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {tkt.type.toUpperCase()} · {tkt.category} · {tkt.userEmail || tkt.ownerId}{' '}
                          · v{tkt.appVersion} ({tkt.platform}) · {formatDateTime(tkt.createdAt)}
                        </p>
                      </div>
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setTicketDrafts((prev) => ({
                            ...prev,
                            [tkt.id]: {
                              ...draft,
                              status: e.target.value as SupportTicketStatus,
                            },
                          }))
                        }
                        className="kuro-liquid-input h-9 rounded-xl px-2.5 text-xs font-semibold"
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200">{tkt.message}</p>
                    {tkt.stepsToReproduce && (
                      <p className="rounded-xl bg-slate-100/80 p-2.5 text-[11px] text-slate-600 dark:bg-white/[0.04] dark:text-slate-300">
                        <span className="font-bold">Steps: </span>
                        {tkt.stepsToReproduce}
                      </p>
                    )}
                    {(tkt.contentTitle || tkt.serverName || tkt.issueKind) && (
                      <p className="font-mono text-[11px] text-amber-600 dark:text-amber-300">
                        {tkt.contentType?.toUpperCase()} · {tkt.contentTitle || '—'}{' '}
                        {tkt.episodeNumber ? `Ep ${tkt.episodeNumber}` : ''}{' '}
                        {tkt.serverName ? `· ${tkt.serverName}` : ''}{' '}
                        {tkt.issueKind ? `· ${tkt.issueKind}` : ''}
                      </p>
                    )}
                    {tkt.diagnostics && (
                      <pre className="max-h-36 overflow-auto rounded-xl bg-black/80 p-2.5 font-mono text-[10px] text-emerald-300">
                        {tkt.diagnostics}
                      </pre>
                    )}
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <textarea
                        rows={2}
                        value={draft.response}
                        onChange={(e) =>
                          setTicketDrafts((prev) => ({
                            ...prev,
                            [tkt.id]: { ...draft, response: e.target.value },
                          }))
                        }
                        placeholder="Write reply visible to the user..."
                        className="kuro-liquid-input flex-1 rounded-xl p-2.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={savingId === tkt.id}
                        onClick={() => handleSaveTicket(tkt.id)}
                        className="kuro-crimson-cta inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold self-end"
                      >
                        {savingId === tkt.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'beta' && (
        <div className="space-y-3">
          {feedback.length === 0 ? (
            <div className="kuro-liquid-glass rounded-[26px] p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {loading ? 'Loading beta feedback...' : 'No beta feedback submissions yet.'}
            </div>
          ) : (
            feedback.map((fb) => {
              const draft = feedbackDrafts[fb.id] || {
                status: fb.status,
                note: fb.adminNote || '',
              };
              return (
                <div
                  key={fb.id}
                  className="kuro-liquid-glass rounded-[24px] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {fb.area.replace('_', ' ').toUpperCase()} · {fb.rating}/5{' '}
                        {fb.betaEnrolled ? '(Beta)' : ''}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {fb.userEmail || fb.ownerId} · v{fb.appVersion} ({fb.platform}) ·{' '}
                        {formatDateTime(fb.createdAt)}
                      </p>
                    </div>
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        setFeedbackDrafts((prev) => ({
                          ...prev,
                          [fb.id]: { ...draft, status: e.target.value as BetaFeedbackStatus },
                        }))
                      }
                      className="kuro-liquid-input h-9 rounded-xl px-2.5 text-xs font-semibold"
                    >
                      <option value="new">New</option>
                      <option value="reviewed">Reviewed</option>
                      <option value="planned">Planned</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200">{fb.message}</p>
                  {fb.enabledFlags.length > 0 && (
                    <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      Flags: {fb.enabledFlags.join(', ')}
                    </p>
                  )}
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <textarea
                      rows={2}
                      value={draft.note}
                      onChange={(e) =>
                        setFeedbackDrafts((prev) => ({
                          ...prev,
                          [fb.id]: { ...draft, note: e.target.value },
                        }))
                      }
                      placeholder="Optional note visible to the user..."
                      className="kuro-liquid-input flex-1 rounded-xl p-2.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={savingId === fb.id}
                      onClick={() => handleSaveFeedback(fb.id)}
                      className="kuro-crimson-cta inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold self-end"
                    >
                      {savingId === fb.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span>Save</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

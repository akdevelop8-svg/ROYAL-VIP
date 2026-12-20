import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Headphones,
  Megaphone,
  Send,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { StatusText } from '../../components/StatusText';
import { ROYAL_SUPPORT_LINKS, type RoyalSupportChannel } from '../../config/supportLinks';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { demoRequestsService } from '../../services/demoServices';
import type { SupportMessage } from '../../types';
import { formatDateTime } from '../../utils/format';

const CHANNEL_VISUALS: Record<
  RoyalSupportChannel['id'],
  { icon: React.ComponentType<{ className?: string }>; badgeTone: string; cardTone: string }
> = {
  channel: {
    icon: Megaphone,
    badgeTone: 'bg-royal-800 text-white',
    cardTone: 'bg-blue-50/70 border-blue-200 hover:border-blue-400',
  },
  group: {
    icon: Users,
    badgeTone: 'bg-amber-500 text-slate-950',
    cardTone: 'bg-amber-50/80 border-amber-200 hover:border-amber-400',
  },
  account: {
    icon: UserCheck,
    badgeTone: 'bg-emerald-600 text-white',
    cardTone: 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-400',
  },
};

export function SupportPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyHandle = async (channel: RoyalSupportChannel) => {
    try {
      await navigator.clipboard.writeText(channel.handle);
      setCopiedId(channel.id);
      showToast('Copied', 'success', channel.handle);
      window.setTimeout(() => setCopiedId((prev) => (prev === channel.id ? null : prev)), 1800);
    } catch {
      showToast('Telegram Handle', 'info', channel.handle);
    }
  };

  const loadMessages = async () => {
    if (!user) return;
    const list = await demoRequestsService.listSupportMessagesForUser(user.id);
    setMessages(list);
  };

  useEffect(() => {
    loadMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleFileAttach = async (file: File) => {
    setErrorMsg(null);
    setUploadingAttachment(true);
    try {
      const uploaded = await demoRequestsService.uploadReceiptImage(file);
      setAttachmentName(file.name);
      setAttachmentUrl(uploaded.url);
      showToast('Image Attached', 'success', file.name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload attachment image.');
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);
    if (!subject.trim() || subject.trim().length < 3) {
      setErrorMsg('Enter a subject (min 3 characters).');
      return;
    }
    if (!body.trim() || body.trim().length < 6) {
      setErrorMsg('Enter a message (min 6 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const ticket = await demoRequestsService.submitSupportMessage(
        user.id,
        subject,
        body,
        attachmentName || undefined,
        attachmentUrl || undefined
      );
      setSubject('');
      setBody('');
      setAttachmentName('');
      setAttachmentUrl('');
      await loadMessages();
      showToast('Support Sent', 'success', `Ticket ${ticket.id} submitted.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 animate-royal-in">
      {/* Primary ROYAL Official Support Contacts */}
      <section
        aria-labelledby="support-contacts-heading"
        className="royal-shiny-card rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl royal-shiny-navy text-amber-300 flex items-center justify-center shrink-0">
            <Headphones className="w-4 h-4" />
          </span>
          <div>
            <h1 id="support-contacts-heading" className="text-lg font-extrabold text-slate-950 tracking-tight">
              Support · ROYAL Official Contacts
            </h1>
            <p className="text-[11px] text-slate-500">
              Official Telegram Channel, Group &amp; Personal Support Account
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {ROYAL_SUPPORT_LINKS.map((item) => {
            const visual = CHANNEL_VISUALS[item.id];
            const Icon = visual.icon;
            const isCopied = copiedId === item.id;
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${visual.cardTone}`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${visual.badgeTone}`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 leading-tight">
                        {item.enLabel}
                      </p>
                      <p className="text-sm font-extrabold text-royal-900 mt-0.5 truncate">
                        {item.handle}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 h-8 px-3 rounded-lg royal-shiny-navy text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-110 transition-all"
                  >
                    <span>{item.buttonLabel}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopyHandle(item)}
                    aria-label={`Copy ${item.handle}`}
                    className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {isCopied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{isCopied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-6 royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3.5">
          <div>
            <h2 className="text-sm font-extrabold text-slate-950 tracking-tight">Send Support Ticket</h2>
            <p className="text-[11px] text-slate-500">Submit an in-app inquiry to ROYAL Admin</p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
            >
              {errorMsg}
            </div>
          )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="support-subject" className="block text-xs font-semibold text-slate-700 mb-1">
              Subject
            </label>
            <input
              id="support-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
            />
          </div>

          <div>
            <label htmlFor="support-message" className="block text-xs font-semibold text-slate-700 mb-1">
              Message
            </label>
            <textarea
              id="support-message"
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Describe your question or feedback..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 focus:outline-none focus:border-royal-700 focus:ring-2 focus:ring-royal-700/15"
            />
          </div>

          <div>
            <label htmlFor="support-attach" className="block text-xs font-semibold text-slate-700 mb-1">
              Screenshot Attachment (Optional, PNG/JPG/WEBP)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="support-attach"
                type="text"
                readOnly
                value={attachmentName}
                placeholder="No image uploaded"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-950 focus:outline-none"
              />
              <label className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingAttachment ? 'Uploading...' : 'Attach'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  disabled={uploadingAttachment}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileAttach(f);
                  }}
                />
              </label>
            </div>
            {attachmentUrl && (
              <div className="mt-2 flex items-center gap-3">
                <img
                  src={attachmentUrl}
                  alt="Uploaded attachment preview"
                  className="h-14 w-14 rounded-lg object-cover border border-slate-200"
                />
                <button
                  type="button"
                  onClick={() => {
                    setAttachmentName('');
                    setAttachmentUrl('');
                  }}
                  className="text-[11px] font-semibold text-red-700 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || uploadingAttachment}
            className="w-full h-9 rounded-lg royal-shiny-gold text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'Sending...' : 'Send Message'}</span>
          </button>
        </form>
      </section>

      <section className="lg:col-span-6 royal-shiny-card rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-950">Tickets</h2>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">{messages.length}</span>
        </div>

        {messages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
            No support tickets yet.
          </div>
        ) : (
          <div className="space-y-3.5">
            {messages.map((m) => (
              <article
                key={m.id}
                className="rounded-xl border border-slate-200 p-4 space-y-2 bg-slate-50/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-sm text-slate-950">{m.subject}</h3>
                  <StatusText status={m.status} />
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{m.message}</p>
                {m.attachmentUrl && (
                  <img
                    src={m.attachmentUrl}
                    alt={m.attachmentName || 'Ticket attachment'}
                    className="max-h-36 rounded-lg border border-slate-200 object-cover"
                  />
                )}
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {m.id} · {formatDateTime(m.submittedAt)}
                </p>
                {m.adminReply && (
                  <div className="mt-2 rounded-xl bg-royal-50 border border-royal-200 p-3 text-xs text-royal-950">
                    <p className="font-bold text-royal-900">
                      Reply ({m.repliedBy || 'Admin'})
                    </p>
                    <p className="mt-1 leading-relaxed">{m.adminReply}</p>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
      </div>
    </div>
  );
}

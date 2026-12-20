import React, { useState } from 'react';
import { Check, ImagePlus, Megaphone, Send, Trash2, Users } from 'lucide-react';
import { ROYAL_LOGO_SRC } from '../BrandLogo';
import { StatusText } from '../StatusText';
import type { Announcement, UserProfile } from '../../types';
import { formatDateTime } from '../../utils/format';

interface AdminBroadcastSectionProps {
  announcements: Announcement[];
  customers: UserProfile[];
  onUploadImage: (file: File) => Promise<{ url: string; filename: string }>;
  onCreateBroadcast: (input: {
    title: string;
    highlights: string[];
    ctaLabel: string;
    imageUrl?: string;
    targetUserId: string;
  }) => Promise<void>;
  onToggleBroadcast: (id: string, isActive: boolean) => Promise<void>;
}

export function AdminBroadcastSection({
  announcements,
  customers,
  onUploadImage,
  onCreateBroadcast,
  onToggleBroadcast,
}: AdminBroadcastSectionProps) {
  const [title, setTitle] = useState('');
  const [highlightsText, setHighlightsText] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Acknowledge');
  const [targetUserId, setTargetUserId] = useState<string>('all');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [imageName, setImageName] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewLines = highlightsText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const targetCustomer =
    targetUserId !== 'all' ? customers.find((c) => c.id === targetUserId) : null;

  const handleImageSelect = async (file: File) => {
    setErrorMsg(null);
    setUploading(true);
    try {
      const saved = await onUploadImage(file);
      setImageUrl(saved.url);
      setImageName(file.name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload broadcast image.');
    } finally {
      setUploading(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (title.trim().length < 2) {
      setErrorMsg('Enter an announcement title (min 2 characters).');
      return;
    }
    setPublishing(true);
    try {
      await onCreateBroadcast({
        title: title.trim(),
        highlights: previewLines.length > 0 ? previewLines : ['Notice posted by ROYAL Admin.'],
        ctaLabel: ctaLabel.trim() || 'Acknowledge',
        imageUrl: imageUrl || undefined,
        targetUserId,
      });
      setTitle('');
      setHighlightsText('');
      setCtaLabel('Acknowledge');
      setTargetUserId('all');
      setImageUrl('');
      setImageName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to publish broadcast.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Composer */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <Megaphone className="w-5 h-5 text-royal-800" />
            <div>
              <h1 className="text-lg font-extrabold text-slate-950">Compose Broadcast Message</h1>
              <p className="text-xs text-slate-500">
                Send notices with optional images to all registered customers or one selected customer.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handlePublish} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="bc-target" className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Audience
                </label>
                <select
                  id="bc-target"
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  <option value="all">All Registered Customers</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.displayName} ({c.fullPhone})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="bc-cta" className="block text-xs font-semibold text-slate-700 mb-1">
                  Button Label
                </label>
                <input
                  id="bc-cta"
                  type="text"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="Acknowledge"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div>
              <label htmlFor="bc-title" className="block text-xs font-semibold text-slate-700 mb-1">
                Announcement Title
              </label>
              <input
                id="bc-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Updated CBE Deposit Instructions"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div>
              <label htmlFor="bc-lines" className="block text-xs font-semibold text-slate-700 mb-1">
                Announcement Message (one bullet per line)
              </label>
              <textarea
                id="bc-lines"
                rows={4}
                value={highlightsText}
                onChange={(e) => setHighlightsText(e.target.value)}
                placeholder={'Line 1: Important announcement detail\nLine 2: Effective schedule or action'}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Broadcast Image (Optional, PNG/JPG/WEBP up to 3 MB)
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-royal-800" />
                  <span>{uploading ? 'Uploading...' : imageUrl ? 'Change Image' : 'Upload Image'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageSelect(f);
                    }}
                  />
                </label>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl('');
                      setImageName('');
                    }}
                    className="min-h-[38px] px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove ({imageName || 'image'})</span>
                  </button>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={publishing || uploading}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl royal-shiny-gold text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>{publishing ? 'Sending Broadcast...' : 'Send Broadcast'}</span>
            </button>
          </form>
        </section>

        {/* Live Customer Preview */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-slate-950">Live Customer Preview</h2>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-royal-800">
              <Users className="w-3.5 h-3.5" />
              <span>{targetCustomer ? `${targetCustomer.displayName} (${targetCustomer.fullPhone})` : 'All Customers'}</span>
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 shadow-sm overflow-hidden bg-white">
            <div className="bg-royal-950 px-4 py-3 text-white flex items-center gap-2.5 border-b border-amber-400/30">
              <img
                src={ROYAL_LOGO_SRC}
                alt="ROYAL"
                className="w-8 h-8 rounded-lg object-contain border border-amber-400/60 bg-slate-950 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-amber-300 uppercase tracking-wider">Notice</p>
                <p className="text-sm font-bold truncate">{title.trim() || 'Announcement Title Preview'}</p>
              </div>
            </div>

            <div className="p-4 space-y-3">
              {imageUrl && (
                <img
                  src={imageUrl}
                  alt="Broadcast preview"
                  className="w-full max-h-44 object-cover rounded-xl border border-slate-200"
                />
              )}
              <ul className="space-y-2 text-xs text-slate-700">
                {(previewLines.length > 0 ? previewLines : ['Your message highlights appear here.']).map((line, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" />
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              <div className="w-full py-2 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs text-center">
                {ctaLabel.trim() || 'Acknowledge'}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Broadcast Archive */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <h2 className="text-base font-extrabold text-slate-950">Published Broadcasts ({announcements.length})</h2>
        {announcements.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">No broadcast messages published yet.</p>
        ) : (
          <div className="space-y-3">
            {announcements.map((a) => {
              const recipient =
                a.targetUserId && a.targetUserId !== 'all'
                  ? customers.find((c) => c.id === a.targetUserId)
                  : null;
              return (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {a.imageUrl && (
                      <img
                        src={a.imageUrl}
                        alt={a.title}
                        className="w-20 h-20 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    )}
                    <div className="space-y-1 text-xs min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-950">{a.title}</span>
                        <StatusText status={a.isActive ? 'active' : 'inactive'} />
                        <span className="text-[11px] font-semibold text-royal-800">
                          Target: {recipient ? `${recipient.displayName} (${recipient.fullPhone})` : a.targetUserId && a.targetUserId !== 'all' ? a.targetUserId : 'All Customers'}
                        </span>
                      </div>
                      <ul className="list-disc list-inside text-slate-600 space-y-0.5">
                        {a.highlights.map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {a.id} · {formatDateTime(a.createdAt)} · By {a.createdBy}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleBroadcast(a.id, !a.isActive)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold shrink-0 cursor-pointer self-start"
                  >
                    {a.isActive ? 'Disable' : 'Enable'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

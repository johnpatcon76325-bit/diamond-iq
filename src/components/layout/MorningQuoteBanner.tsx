import React, { useState } from 'react';
import { Bell, BellRing, Sparkles } from 'lucide-react';
import type { DailyQuote } from '../../types/domain';

interface MorningQuoteBannerProps {
  quote: DailyQuote;
  pushEnabled: boolean;
  isStudent: boolean;
  onEnablePush: () => Promise<boolean>;
}

export const MorningQuoteBanner: React.FC<MorningQuoteBannerProps> = ({
  quote,
  pushEnabled,
  isStudent,
  onEnablePush,
}) => {
  const [pushMsg, setPushMsg] = useState<string | null>(null);

  const handleEnable = async () => {
    try {
      const ok = await onEnablePush();
      setPushMsg(
        ok
          ? 'Morning lock-screen quotes enabled! (On iPhone, tap Share → Add to Home Screen once.)'
          : 'Browser notifications were not granted or Web Push is unavailable on this browser. On iPhone, Add to Home Screen first.'
      );
    } catch {
      setPushMsg('Unable to register push token. Allow notifications in browser settings and retry.');
    }
  };

  return (
    <div className="rounded-2xl bg-gradient-to-r from-cyan-500/15 via-blue-600/15 to-emerald-500/15 border border-cyan-400/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-xl bg-amber-400/15 border border-amber-400/40 shrink-0">
          <Sparkles className="w-4 h-4 text-amber-300" />
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
            Morning Motivation · {quote.dateKey}
          </div>
          <p className="text-sm font-semibold text-white">“{quote.text}”</p>
          <p className="text-[11px] text-slate-400">
            — {quote.author} {quote.customByCoach ? '· Custom from Coach' : ''}
          </p>
          {pushMsg && <p className="text-[11px] text-emerald-300 mt-1">{pushMsg}</p>}
        </div>
      </div>

      {isStudent && (
        <button
          type="button"
          onClick={handleEnable}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition ${
            pushEnabled
              ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
              : 'bg-slate-900/90 hover:bg-slate-800 border-cyan-400/40 text-cyan-200'
          }`}
        >
          {pushEnabled ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
          <span>{pushEnabled ? 'Morning Alerts On' : 'Enable Lock-Screen Alerts'}</span>
        </button>
      )}
    </div>
  );
};

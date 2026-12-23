import React, { useState } from 'react';
import { Award, MessageSquare, Send, Video } from 'lucide-react';
import type { CoachUpdate } from '../../types/domain';

interface UpdatesTabProps {
  updates: CoachUpdate[];
  isCoach: boolean;
  onPostUpdate: (message: string) => Promise<void>;
  onOpenLinkedVideo: (videoId: string) => void;
}

export const UpdatesTab: React.FC<UpdatesTabProps> = ({
  updates,
  isCoach,
  onPostUpdate,
  onOpenLinkedVideo,
}) => {
  const [message, setMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    await onPostUpdate(message.trim());
    setMessage('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-cyan-400" />
          Real-Time Coaching Updates & Milestones
        </h2>
        <p className="text-xs text-slate-400">
          Daily notes, newly analyzed clips, plan updates, and automatic milestone celebrations sync live here.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="hud-panel rounded-2xl p-4 flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={
            isCoach
              ? 'Send a daily update, drill reminder, or feedback to this student...'
              : 'Reply to your coach or share how your session felt today...'
          }
          className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold px-5 py-2.5 text-sm transition"
        >
          <Send className="w-4 h-4" />
          Post Update
        </button>
      </form>

      <div className="space-y-3">
        {updates.map((u) => {
          const isMilestone = u.category === 'milestone';
          return (
            <div
              key={u.id}
              className={`hud-panel rounded-2xl p-4 space-y-2 border ${
                isMilestone ? 'border-emerald-400/45 bg-emerald-500/10' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-white flex items-center gap-1.5">
                  {isMilestone && <Award className="w-4 h-4 text-emerald-400" />}
                  {u.authorName}
                  <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-slate-800 text-cyan-300">
                    {u.authorRole}
                  </span>
                </span>
                <span className="text-slate-500 text-[11px]">
                  {new Date(u.createdAt).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">{u.message}</p>
              {u.linkedVideoId && (
                <button
                  type="button"
                  onClick={() => onOpenLinkedVideo(u.linkedVideoId!)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/35 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <Video className="w-3.5 h-3.5" />
                  Open Analyzed Video →
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

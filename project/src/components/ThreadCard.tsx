import { useState } from 'react';
import type { Thread, User } from '@/lib/db';
import { MessageSquare, Clock3, Users, Pin, Bookmark, Flag, ThumbsUp, ThumbsDown } from 'lucide-react';
import { Nickname } from './CommentTree';
import { ReportModal } from './ReportModal';

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин назад`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} ч назад`;
  return `${Math.floor(h / 24)} д назад`;
}

function plural(n: number) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'ответ';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'ответа';
  return 'ответов';
}

export function ThreadCard({
  thread,
  commentCount,
  onOpen,
  premium,
  bookmarked,
  score,
  myVote,
  onVote,
  onBookmark,
}: {
  thread: Thread & { author?: User };
  commentCount: number;
  onOpen: () => void;
  premium: boolean;
  bookmarked: boolean;
  score: number;
  myVote: 0 | 1 | -1;
  onVote: (dir: 1 | -1) => void;
  onBookmark: () => void;
}) {
  const [reportOpen, setReportOpen] = useState(false);
  const [likeBounce, setLikeBounce] = useState(0);
  const [bmBounce, setBmBounce] = useState(0);

  return (
    <article className="card-base hover-glow feed-card p-4 cursor-pointer" onClick={onOpen}>
      <div className="flex items-center gap-2 mb-2 flex-wrap">
        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-accent-soft text-accent">{thread.game}</span>
        {premium && (
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-yellow-400/15 text-yellow-500 flex items-center gap-1">
            <Pin size={10} /> Premium
          </span>
        )}
        {thread.status === 'pending' && (
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-yellow-500/10 text-yellow-500">На проверке</span>
        )}
        <span className="text-[11px] text-dim flex items-center gap-1 ml-auto">
          <Clock3 size={10} /> {timeAgo(thread.created_at)}
        </span>
      </div>

      <h3 className="font-bold text-main leading-snug mb-1.5">{thread.title}</h3>
      <p className="text-sm text-dim line-clamp-2 leading-relaxed mb-3">{thread.body}</p>

      {thread.image && <img src={thread.image} alt="" className="rounded-xl max-h-48 object-cover mb-3 w-full" />}

      {thread.section === 'teammates' && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {[
            thread.game_rank && { icon: '🏆', label: thread.game_rank },
            thread.play_time && { icon: '🕒', label: thread.play_time },
            thread.microphone && { icon: '🎙', label: `Мик: ${thread.microphone}` },
            thread.contact && { icon: '📡', label: thread.contact },
          ].filter(Boolean).map((b: any, i) => (
            <span key={i} className="text-[11px] px-2.5 py-1 rounded-full border border-soft text-dim font-medium">
              {b.icon} {b.label}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <Nickname profile={thread.author} />
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            className={`flex items-center gap-1 text-xs px-2 py-1 rounded-lg transition-all active:scale-95 ${myVote === 1 ? 'text-emerald-400 bg-emerald-500/10' : 'text-dim hover:text-main'}`}
            onClick={() => { setLikeBounce((n) => n + 1); onVote(myVote === 1 ? -1 : 1); }}
            title="Плюс в карму"
          >
            <span key={likeBounce} className={`inline-flex ${likeBounce ? 'icon-bounce' : ''}`}><ThumbsUp size={12} /></span> {score}
          </button>
          <button
            className={`flex items-center gap-1 text-xs px-2 py-1 rounded-lg transition-all active:scale-95 ${myVote === -1 ? 'text-red-400 bg-red-500/10' : 'text-dim hover:text-main'}`}
            onClick={() => { setLikeBounce((n) => n + 1); onVote(myVote === -1 ? 1 : -1); }}
            title="Минус в карму"
          >
            <ThumbsDown size={12} />
          </button>
          <button
            className={`p-1.5 rounded-lg transition-all active:scale-95 ${bookmarked ? 'text-yellow-400' : 'text-dim hover:text-main'}`}
            onClick={() => { setBmBounce((n) => n + 1); onBookmark(); }}
            title="Сохранить в закладки"
          >
            <span key={bmBounce} className={`inline-flex ${bmBounce ? 'icon-bounce ring-pulse rounded-lg' : ''}`}>
              <Bookmark size={14} fill={bookmarked ? 'currentColor' : 'none'} />
            </span>
          </button>
          <button
            className="p-1.5 rounded-lg text-dim hover:text-red-400 transition-colors"
            onClick={() => setReportOpen(true)}
            title="Пожаловаться"
          >
            <Flag size={14} />
          </button>
          <span className="text-xs text-dim flex items-center gap-1.5">
            <Users size={13} className={thread.section === 'teammates' ? 'text-accent' : ''} />
            <MessageSquare size={13} /> {commentCount} {plural(commentCount)}
          </span>
        </div>
      </div>

      {reportOpen && <ReportModal targetType="thread" targetId={thread.id} onClose={() => setReportOpen(false)} />}
    </article>
  );
}

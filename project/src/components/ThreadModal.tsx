import { useState } from 'react';
import { useSession } from '@/lib/store';
import type { Comment, Thread, User } from '@/lib/db';
import { CommentTree, Nickname } from './CommentTree';
import { ReplyModal } from './ReplyModal';
import { ReportModal } from './ReportModal';
import { Bookmark } from './Bookmark';
import { X, Clock3, Bookmark as BookmarkIcon } from 'lucide-react';

interface Props {
  thread: Thread & { author?: User };
  comments: (Comment & { author?: User })[];
  onOpenProfile: (p: User) => void;
  onClose: () => void;
}

export function ThreadModal({ thread, comments, onOpenProfile, onClose }: Props) {
  const { profile, refreshProfile } = useSession();
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [replyRoot, setReplyRoot] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const threadComments = comments.filter((c) => c.thread_id === thread.id && c.status !== 'hidden');

  const bookmarked = profile?.bookmarks.includes(thread.id) ?? false;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div className="card-base modal-spring w-full max-w-2xl mx-auto my-0 sm:my-8 sm:rounded-[22px] rounded-none p-5 sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-accent-soft text-accent">{thread.game}</span>
              {thread.status === 'pending' && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-yellow-500/10 text-yellow-500">На проверке</span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-main leading-snug">{thread.title}</h2>
          </div>
          <button onClick={onClose} className="text-dim hover:text-main shrink-0"><X size={20} /></button>
        </div>

        <div className="text-xs text-dim flex items-center gap-2 mb-4 flex-wrap">
          <Nickname profile={thread.author} onOpenProfile={onOpenProfile} />
          <span className="flex items-center gap-1"><Clock3 size={11} /> {new Date(thread.created_at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
          <span className="flex items-center gap-2 ml-auto">
            <Bookmark threadId={thread.id} />
            <button
              className="flex items-center gap-1 hover:text-red-400 transition-colors"
              onClick={() => setReportOpen(true)}
              title="Пожаловаться"
            >
              ⚑ Пожаловаться
            </button>
          </span>
        </div>

        <p className="text-sm leading-relaxed text-main whitespace-pre-line mb-4">{thread.body}</p>
        {thread.image && <img src={thread.image} alt="" className="rounded-2xl max-h-80 object-cover mb-4" />}

        {thread.section === 'teammates' && (
          <div className="p-4 rounded-2xl border border-soft bg-accent-soft/30 mb-5">
            <div className="text-xs font-bold text-accent mb-2.5">Анкета тиммейта</div>
            <div className="grid grid-cols-2 gap-2">
              {[
                ['Ранг', thread.game_rank],
                ['Время', thread.play_time],
                ['Микрофон', thread.microphone],
                ['Связь', thread.contact],
              ].map(([k, v]) => v && (
                <div key={k as string} className="text-xs">
                  <div className="text-dim">{k}</div>
                  <div className="font-semibold text-main">{v}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <button className="btn-accent w-full py-2.5 text-sm mb-5" onClick={() => (profile ? setReplyRoot(true) : null)} disabled={!profile}>
          {profile ? 'Написать ответ' : 'Войдите, чтобы ответить'}
        </button>

        <h3 className="text-sm font-bold text-dim mb-3">Ответы ({threadComments.length})</h3>
        <CommentTree comments={threadComments} onOpenProfile={onOpenProfile} onReply={(c) => profile && setReplyTo(c)} />
      </div>

      {replyRoot && <ReplyModal thread={thread} parent={null} onClose={() => setReplyRoot(false)} />}
      {replyTo && <ReplyModal thread={thread} parent={replyTo} onClose={() => setReplyTo(null)} />}
      {reportOpen && <ReportModal targetType="thread" targetId={thread.id} onClose={() => setReportOpen(false)} />}
    </div>
  );
}

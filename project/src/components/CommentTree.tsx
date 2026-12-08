import { useMemo, useState } from 'react';
import type { Comment, User } from '@/lib/db';
import { Clock3, MessageSquare, Flag } from 'lucide-react';
import { ReportModal } from './ReportModal';

interface CommentWithAuthor extends Comment {
  author?: User;
}

/** Curved L-shaped connector arrow pointing at the child card's left edge. */
function BranchArrow({ highlighted, dimmed }: { highlighted: boolean; dimmed: boolean }) {
  const color = highlighted ? 'var(--accent)' : 'var(--text-dim)';
  return (
    <svg
      width="22"
      height="30"
      viewBox="0 0 22 30"
      fill="none"
      className="shrink-0 -mb-[6px] transition-opacity"
      style={{ opacity: dimmed ? 0.3 : 1 }}
    >
      <path
        d="M4 2 V14 Q4 18 8 18 H14"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        className="transition-colors arrow-glow"
      />
      <path d="M13 13.5 L19 18 L13 22.5 Z" fill={color} className="transition-colors" />
    </svg>
  );
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин назад`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} ч назад`;
  const d = Math.floor(h / 24);
  return `${d} д назад`;
}

export function Nickname({
  profile,
  onOpenProfile,
}: {
  profile?: User;
  onOpenProfile?: (p: User) => void;
}) {
  if (!profile) return <span className="text-sm font-semibold text-dim">Гость</span>;
  const gradient = profile.cosmetics?.nicknameGradient;
  return (
    <button
      className="text-sm font-semibold hover:underline underline-offset-2 transition-all"
      style={{
        background: gradient || 'var(--text)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        backgroundClip: 'text',
      }}
      onClick={() => onOpenProfile?.(profile)}
    >
      {profile.nickname}
    </button>
  );
}

function Avatar({ profile, size = 32 }: { profile?: User; size?: number }) {
  const neon = profile?.cosmetics?.avatarFrame === 'neon';
  if (profile?.avatar) {
    return (
      <img
        src={profile.avatar}
        alt=""
        className="rounded-full object-cover shrink-0"
        style={{
          width: size,
          height: size,
          boxShadow: neon ? '0 0 10px 2px rgba(255,255,255,0.5)' : undefined,
        }}
      />
    );
  }
  return (
    <span
      className="rounded-full flex items-center justify-center text-white font-bold shrink-0"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: profile?.cosmetics?.nicknameGradient || 'var(--accent)',
        boxShadow: neon ? '0 0 10px 2px rgba(255,255,255,0.5)' : undefined,
      }}
    >
      {profile?.nickname?.[0]?.toUpperCase() ?? '?'}
    </span>
  );
}

interface CommentNodeProps {
  comment: CommentWithAuthor;
  replies: CommentWithAuthor[];
  childrenMap: Map<string, CommentWithAuthor[]>;
  depth: number;
  highlightIds: Set<string>;
  onEnter: (id: string) => void;
  onLeave: () => void;
  onOpenProfile: (p: User) => void;
  onReply: (c: Comment) => void;
}

function CommentNode({
  comment, replies, childrenMap, depth, highlightIds, onEnter, onLeave, onOpenProfile, onReply,
}: CommentNodeProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const childCount = countDescendants(comment.id, childrenMap);

  return (
    <div>
      <div className="flex flex-col">
        {comment.parent_id !== null && (
          <button
            className="self-start -ml-1"
            onMouseEnter={() => onEnter(comment.id)}
            onMouseLeave={onLeave}
            onClick={() => setCollapsed(!collapsed)}
            aria-label="Свернуть/развернуть ветку"
          >
            <BranchArrow highlighted={highlightIds.has(comment.id)} dimmed={!highlightIds.has(comment.id) && highlightIds.size > 0} />
          </button>
        )}
        <div
          className="card-base p-3 sm:p-4"
          style={{
            borderColor: highlightIds.has(comment.id) ? 'var(--accent)' : undefined,
          }}
          onMouseEnter={() => onEnter(comment.id)}
          onMouseLeave={onLeave}
        >
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <Avatar profile={comment.author} size={24} />
            <Nickname profile={comment.author} onOpenProfile={onOpenProfile} />
            {comment.author && <span className="text-[11px] text-dim">@{comment.author.username}</span>}
            {comment.author?.status === 'verified' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-accent-soft text-accent font-semibold">
                Проверенный
              </span>
            )}
            <span className="text-[11px] text-dim flex items-center gap-1">
              <Clock3 size={10} /> {timeAgo(comment.created_at)}
            </span>
          </div>
          {comment.status === 'pending' && (
            <div className="mb-2 text-[11px] font-semibold text-yellow-500 bg-yellow-500/10 rounded-lg px-2.5 py-1 inline-flex items-center gap-1">
              На проверке
            </div>
          )}
          <p className="text-sm leading-relaxed text-main">{comment.body}</p>
          {comment.image && (
            <img src={comment.image} alt="" className="mt-2 rounded-xl max-h-64 object-cover" />
          )}
          <div className="mt-2 flex items-center gap-3">
            <button
              className="text-xs text-dim hover:text-accent transition-colors flex items-center gap-1"
              onClick={() => onReply(comment)}
            >
              <MessageSquare size={12} /> Ответить
            </button>
            <button
              className="text-xs text-dim hover:text-red-400 transition-colors flex items-center gap-1"
              onClick={() => setReportOpen(true)}
              title="Пожаловаться"
            >
              <Flag size={11} /> Пожаловаться
            </button>
          </div>
        </div>
      </div>

      {collapsed && childCount > 0 ? (
        <button className="ml-4 mt-1.5 chip px-3 py-1 text-xs active:scale-95" onClick={() => setCollapsed(false)}>
          Развернуть ветку ({childCount} {plural(childCount)})
        </button>
      ) : (
        replies.length > 0 && (
          <div
            className={`flex flex-col gap-2 mt-2 branch-collapse ${collapsed ? 'branch-hidden' : 'branch-shown'}`}
            style={{ paddingLeft: 'min(18px, 14px)' }}
          >
            {replies.map((r) => (
              <CommentNode
                key={r.id}
                comment={r}
                replies={childrenMap.get(r.id) ?? []}
                childrenMap={childrenMap}
                depth={depth + 1}
                highlightIds={highlightIds}
                onEnter={onEnter}
                onLeave={onLeave}
                onOpenProfile={onOpenProfile}
                onReply={onReply}
              />
            ))}
          </div>
        )
      )}

      {reportOpen && <ReportModal targetType="comment" targetId={comment.id} onClose={() => setReportOpen(false)} />}
    </div>
  );
}

function countDescendants(id: string, map: Map<string, CommentWithAuthor[]>): number {
  let n = 0;
  for (const child of map.get(id) ?? []) {
    n += 1 + countDescendants(child.id, map);
  }
  return n;
}

function plural(n: number) {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'ответ';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'ответа';
  return 'ответов';
}

export function CommentTree({
  comments,
  onOpenProfile,
  onReply,
}: {
  comments: CommentWithAuthor[];
  onOpenProfile: (p: User) => void;
  onReply: (c: Comment) => void;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [highlightIds, setHighlightIds] = useState<Set<string>>(new Set());

  const childrenMap = useMemo(() => {
    const map = new Map<string, CommentWithAuthor[]>();
    for (const c of comments) {
      const key = c.parent_id ?? 'root';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(c);
    }
    for (const list of map.values()) {
      list.sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at));
    }
    return map;
  }, [comments]);

  const enter = (id: string) => {
    setHoveredId(id);
    const ids = new Set<string>([id]);
    const stack = [id];
    while (stack.length) {
      const cur = stack.pop()!;
      for (const child of childrenMap.get(cur) ?? []) {
        ids.add(child.id);
        stack.push(child.id);
      }
    }
    const byId = new Map(comments.map((c) => [c.id, c]));
    let cur = byId.get(id);
    while (cur?.parent_id) {
      ids.add(cur.parent_id);
      cur = byId.get(cur.parent_id);
    }
    setHighlightIds(ids);
  };

  const leave = () => {
    setHoveredId(null);
    setHighlightIds(new Set());
  };

  const roots = childrenMap.get('root') ?? [];

  return (
    <div className="flex flex-col gap-2.5" onMouseLeave={leave}>
      {roots.map((c) => (
        <CommentNode
          key={c.id}
          comment={c}
          replies={childrenMap.get(c.id) ?? []}
          childrenMap={childrenMap}
          depth={0}
          highlightIds={highlightIds}
          onEnter={enter}
          onLeave={leave}
          onOpenProfile={onOpenProfile}
          onReply={onReply}
        />
      ))}
    </div>
  );
}

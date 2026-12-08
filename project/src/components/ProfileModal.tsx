import { useMemo, useRef, useState } from 'react';
import { db_api, xpForLevel, type User, type Thread, type Comment } from '@/lib/db';
import { useSession, useUI } from '@/lib/store';
import { WalletWidget } from './WalletWidget';
import { CoverEditor } from './CoverEditor';
import { X, Settings, BadgeCheck, Gamepad2, FileText, MessageSquare, Pencil, Coins, Mail, AtSign, ThumbsUp } from 'lucide-react';
import { Nickname } from './CommentTree';
import { Bookmark } from './Bookmark';

interface Props {
  profile: User;
  threads: Thread[];
  comments: Comment[];
  onClose: () => void;
  onOpenDm: (peerId: string) => void;
  onOpenProfile: (u: User) => void;
}

const PRESENCE_META: Record<User['presence'], { label: string; color: string }> = {
  online: { label: 'В сети', color: '#22c55e' },
  ingame: { label: 'В игре — ищу пати', color: '#f59e0b' },
  dnd: { label: 'Не беспокоить', color: '#ef4444' },
};

export function ProfileModal({ profile: initial, threads, comments, onClose, onOpenDm }: Props) {
  const { profile: me, setProfile, refreshProfile } = useSession();
  const { pushToast } = useUI();
  const [profile, setProfileState] = useState(initial);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [tab, setTab] = useState<'threads' | 'answers'>('threads');
  const fileRef = useRef<HTMLInputElement>(null);
  const isMe = me?.id === profile.id;

  const myThreads = useMemo(() => threads.filter((t) => t.author_id === profile.id && t.status !== 'hidden'), [threads, profile.id]);
  const myComments = useMemo(() => comments.filter((c) => c.author_id === profile.id && c.status !== 'hidden'), [comments, profile.id]);
  const lvl = xpForLevel(profile.xp);

  const favGames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of myThreads) counts.set(t.game, (counts.get(t.game) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => g);
  }, [myThreads]);

  const presence = PRESENCE_META[profile.presence];

  const saveCover = async (image: string, darken: number): Promise<void> => {
    const u = db_api.updateUser(profile.id, { cover_image: image, cover_darken: darken });
    if (u) {
      setProfileState(u);
      if (isMe) setProfile(u);
      pushToast({ kind: 'coin', title: 'Обложка обновлена' });
    }
  };

  const pickAvatar = async (f: File | undefined) => {
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
      pushToast({ kind: 'error', title: 'Только jpg, png или webp' });
      return;
    }
    if (f.size > 2 * 1024 * 1024) {
      pushToast({ kind: 'error', title: 'Файл больше 2 МБ' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const u = db_api.updateUser(profile.id, { avatar: reader.result as string });
      if (u) { setProfileState(u); if (isMe) setProfile(u); pushToast({ kind: 'coin', title: 'Аватарка обновлена' }); }
    };
    reader.readAsDataURL(f);
  };

  const setPresence = (p: User['presence']) => {
    const u = db_api.updateUser(profile.id, { presence: p });
    if (u) { setProfileState(u); if (isMe) setProfile(u); }
  };

  const openThread = (t: Thread) => {
    // закрываем профиль и открываем тему — App перерисует view
    window.dispatchEvent(new CustomEvent('linkflow_open_thread', { detail: t.id }));
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div className="card-base modal-spring w-full max-w-2xl mx-auto my-0 sm:my-8 sm:rounded-[22px] rounded-none overflow-hidden" onClick={(e) => e.stopPropagation()}>
        {/* обложка: строго задний слой z-0 */}
        <div className="relative z-0 h-36 sm:h-44">
          {profile.cover_image ? (
            <img src={profile.cover_image} alt="" className="absolute inset-0 w-full h-full object-cover" />
          ) : (
            <div className="absolute inset-0" style={{ background: 'linear-gradient(120deg,#111,#2a2a2a 60%,#3a3a3a)' }} />
          )}
          <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${profile.cover_darken / 100})` }} />
          <button onClick={onClose} className="absolute top-3 right-3 p-2 rounded-xl bg-black/40 text-white hover:bg-black/60 transition-colors z-20">
            <X size={18} />
          </button>
        </div>

        <div className="px-5 sm:px-7 pb-6">
          {/* аватарка: поверх обложки z-10, с рамкой цвета карточки */}
          <div className="relative z-10 -mt-10 mb-3 flex items-end justify-between">
            <div className="relative">
              {profile.avatar ? (
                <img
                  src={profile.avatar}
                  alt=""
                  className="w-20 h-20 rounded-full object-cover border-4"
                  style={{ borderColor: 'var(--card)', boxShadow: '0 4px 16px rgba(0,0,0,0.4)' }}
                />
              ) : (
                <span
                  className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-extrabold text-white border-4"
                  style={{
                    background: profile.cosmetics?.nicknameGradient || 'var(--accent)',
                    borderColor: 'var(--card)',
                    boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
                  }}
                >
                  {profile.nickname[0]?.toUpperCase()}
                </span>
              )}
              {/* индикатор статуса */}
              <span
                className="absolute bottom-1 right-1 w-4 h-4 rounded-full border-2"
                style={{ background: presence.color, borderColor: 'var(--card)' }}
                title={presence.label}
              />
            </div>
            {isMe && (
              <div className="flex gap-2">
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pickAvatar(e.target.files?.[0])} />
                <button
                  className="flex items-center gap-1.5 text-xs font-semibold text-dim hover:text-accent transition-colors px-3 py-2 rounded-xl border border-soft bg-card"
                  onClick={() => fileRef.current?.click()}
                >
                  <Settings size={13} /> Сменить аватарку
                </button>
                <button
                  className="flex items-center gap-1.5 text-xs font-semibold text-dim hover:text-accent transition-colors px-3 py-2 rounded-xl border border-soft bg-card"
                  onClick={() => setEditorOpen(true)}
                >
                  <Pencil size={13} /> Обложка
                </button>
                <button
                  className="p-2 rounded-xl border border-soft bg-card text-dim hover:text-accent transition-colors"
                  onClick={() => setEditOpen(true)}
                  title="Редактировать ник и @username"
                >
                  <Pencil size={13} />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap mb-1">
            <Nickname profile={profile} />
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${profile.status === 'verified' ? 'bg-accent-soft text-accent' : 'bg-yellow-500/10 text-yellow-500'}`}>
              {profile.status === 'verified' ? 'Проверенный' : 'Новичок'}
            </span>
            <span className="text-[11px] text-dim flex items-center gap-1" style={{ color: presence.color }}>
              ● {presence.label}
            </span>
            {isMe && (
              <div className="flex gap-1.5">
                {(['online', 'ingame', 'dnd'] as const).map((p) => (
                  <button
                    key={p}
                    className={`chip px-2 py-0.5 text-[10px] ${profile.presence === p ? 'active' : ''}`}
                    onClick={() => setPresence(p)}
                  >
                    {PRESENCE_META[p].label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="text-sm text-dim flex items-center gap-1.5 mb-3">
            <AtSign size={12} /> {profile.username}
            <span className="text-xs">·</span>
            <ThumbsUp size={12} className="text-emerald-400" /> Карма: {profile.reputation}
            <span className="text-xs">·</span>
            <span className="font-bold text-main">{lvl.lvl} lvl</span>
            <span className="text-[11px]">({lvl.cur}/{lvl.need} XP)</span>
          </div>

          {/* прогресс XP */}
          {isMe && (
            <div className="h-1.5 rounded-full overflow-hidden mb-4" style={{ background: 'var(--border)' }}>
              <div className="h-full rounded-full progress-fill" style={{ width: `${(lvl.cur / lvl.need) * 100}%`, background: 'var(--text)' }} />
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 my-4">
            <button
              className={`card-base p-3 text-center transition-all hover:border-accent ${tab === 'threads' ? 'border-accent' : ''}`}
              onClick={() => setTab('threads')}
            >
              <FileText size={15} className="text-accent mx-auto mb-1" />
              <div className="font-bold text-main">{myThreads.length}</div>
              <div className="text-[11px] text-dim">Темы</div>
            </button>
            <button
              className={`card-base p-3 text-center transition-all hover:border-accent ${tab === 'answers' ? 'border-accent' : ''}`}
              onClick={() => setTab('answers')}
            >
              <MessageSquare size={15} className="text-accent mx-auto mb-1" />
              <div className="font-bold text-main">{myComments.length}</div>
              <div className="text-[11px] text-dim">Ответы</div>
            </button>
            <div className="card-base p-3 text-center">
              <Coins size={15} className="text-yellow-400 mx-auto mb-1" />
              <div className="font-bold text-main">{profile.coins}</div>
              <div className="text-[11px] text-dim">LinkPoints</div>
            </div>
          </div>

          {/* вкладка тем или ответов */}
          <div className="mb-4 space-y-2 max-h-72 overflow-y-auto">
            {tab === 'threads' ? (
              myThreads.length === 0 ? <div className="text-xs text-dim py-4 text-center">Тем пока нет</div> :
              myThreads.map((t) => (
                <button key={t.id} className="w-full text-left card-base p-3 hover:border-accent transition-colors" onClick={() => openThread(t)}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-accent-soft text-accent">{t.game}</span>
                    <span className="text-[10px] text-dim">{new Date(t.created_at).toLocaleDateString('ru-RU')}</span>
                    {t.status === 'pending' && <span className="text-[10px] text-yellow-500">На проверке</span>}
                  </div>
                  <div className="text-sm font-bold text-main">{t.title}</div>
                  <p className="text-xs text-dim line-clamp-1 mt-0.5">{t.body}</p>
                </button>
              ))
            ) : (
              myComments.length === 0 ? <div className="text-xs text-dim py-4 text-center">Ответов пока нет</div> :
              myComments.map((c) => {
                const parentThread = threads.find((t) => t.id === c.thread_id);
                return (
                  <button key={c.id} className="w-full text-left card-base p-3 hover:border-accent transition-colors" onClick={() => parentThread && openThread(parentThread)}>
                    <div className="text-[10px] text-dim mb-0.5">в теме: {parentThread?.title ?? '—'}</div>
                    <p className="text-xs text-main line-clamp-2">{c.body}</p>
                    <div className="text-[10px] text-dim mt-1">{new Date(c.created_at).toLocaleDateString('ru-RU')}</div>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap mb-4">
            <Gamepad2 size={14} className="text-dim" />
            {favGames.length > 0 ? favGames.map((g) => (
              <span key={g} className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-accent-soft text-accent">{g}</span>
            )) : (
              <span className="text-xs text-dim">Пока нет любимых игр</span>
            )}
          </div>

          {!isMe && me && (
            <button className="btn-accent w-full py-2.5 text-sm flex items-center justify-center gap-2 mb-4" onClick={() => onOpenDm(profile.id)}>
              <Mail size={15} /> Написать сообщение
            </button>
          )}

          {isMe && <WalletWidget />}

          {isMe && (
            <div className="text-[11px] text-dim mt-4 flex items-center gap-1.5">
              <BadgeCheck size={11} className="text-accent" />
              Статус «Проверенный» даётся за активность на форуме.
            </div>
          )}
        </div>
      </div>

      {editorOpen && (
        <CoverEditor
          initialImage={profile.cover_image}
          initialDarken={profile.cover_darken}
          onSave={saveCover}
          onClose={() => setEditorOpen(false)}
        />
      )}

      {editOpen && (
        <EditProfileModal
          profile={profile}
          onSave={(nickname, username) => {
            const exists = db_api.all().users.find((u) => u.id !== profile.id && u.username.toLowerCase() === username.toLowerCase());
            if (exists) { pushToast({ kind: 'error', title: 'Этот @username уже занят' }); return; }
            const u = db_api.updateUser(profile.id, { nickname, username: username.replace(/^@/, '') });
            if (u) { setProfileState(u); if (isMe) setProfile(u); pushToast({ kind: 'coin', title: 'Профиль обновлён' }); }
            setEditOpen(false);
          }}
          onClose={() => setEditOpen(false)}
        />
      )}
    </div>
  );
}

function EditProfileModal({ profile, onSave, onClose }: {
  profile: User;
  onSave: (nickname: string, username: string) => void;
  onClose: () => void;
}) {
  const [nickname, setNickname] = useState(profile.nickname);
  const [username, setUsername] = useState(profile.username);
  const [err, setErr] = useState('');

  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="card-base modal-in w-full max-w-xs p-5" style={{ borderRadius: 18 }} onClick={(e) => e.stopPropagation()}>
        <h3 className="font-bold text-main text-sm mb-4 flex items-center gap-2"><Pencil size={14} /> Редактировать профиль</h3>
        <div className="space-y-3">
          <input className="input-field px-3.5 py-2.5 text-sm" placeholder="Никнейм" value={nickname} onChange={(e) => setNickname(e.target.value)} />
          <div className="relative">
            <AtSign size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" />
            <input className="input-field pl-9 pr-3.5 py-2.5 text-sm" placeholder="username" value={username} onChange={(e) => setUsername(e.target.value)} />
          </div>
          {err && <div className="text-xs text-red-400 bg-red-500/10 rounded-xl px-3 py-2">{err}</div>}
          <button
            className="btn-accent w-full py-2.5 text-sm"
            onClick={() => {
              if (nickname.trim().length < 2) { setErr('Ник минимум 2 символа'); return; }
              if (!/^[a-zA-Z0-9_]{3,20}$/.test(username.replace(/^@/, ''))) { setErr('ЮЗ: латиница, цифры, _, 3–20 символов'); return; }
              onSave(nickname.trim(), username.trim());
            }}
          >
            Сохранить
          </button>
        </div>
      </div>
    </div>
  );
}

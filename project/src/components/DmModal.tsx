import { useEffect, useMemo, useRef, useState } from 'react';
import { db_api, onChange, SUPPORT_USER, SUPPORT_USER_ID, type User } from '@/lib/db';
import { useSession } from '@/lib/store';
import { X, Search, Send, BadgeCheck } from 'lucide-react';

interface Props {
  initialPeerId?: string;
  onClose: () => void;
  onOpenProfile: (u: User) => void;
}

export function DmModal({ initialPeerId, onClose, onOpenProfile }: Props) {
  const { profile } = useSession();
  const [search, setSearch] = useState('');
  const [peerId, setPeerId] = useState<string | null>(initialPeerId ?? null);
  const [text, setText] = useState('');
  const [, force] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => onChange(() => force((n) => n + 1)), []);

  const me = profile as User;
  const db = db_api.all();

  const peer: User | null = useMemo(() => {
    if (peerId === SUPPORT_USER_ID) return SUPPORT_USER;
    return db.users.find((u) => u.id === peerId) ?? null;
  }, [peerId, db.users]);

  const dialogs = useMemo(() => {
    const list = db_api.supportDialogs().filter((d) => d.userId !== me.id);
    const regular = db.dms
      .filter((m) => m.from_id === me.id || m.to_id === me.id)
      .map((m) => (m.from_id === me.id ? m.to_id : m.from_id))
      .filter((id) => id !== SUPPORT_USER_ID);
    const ids = new Set<string>([...regular, ...list.map((l) => l.userId)]);
    const users = [...ids].map((id) => db.users.find((u) => u.id === id)).filter(Boolean) as User[];
    const q = search.replace(/^@/, '').toLowerCase();
    const filtered = q ? users.filter((u) => u.nickname.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)) : users;
    return filtered.sort((a, b) => {
      if (a.id === SUPPORT_USER_ID) return -1;
      if (b.id === SUPPORT_USER_ID) return 1;
      return 0;
    });
  }, [db, me.id, search]);

  const messages = useMemo(() => {
    if (!peer) return [];
    return db.dms
      .filter((m) => db_api.dmDialogKey(me.id, peer.id) === m.dialog_key)
      .sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at));
  }, [db, peer, me.id]);

  useEffect(() => {
    if (peer) db_api.markDialogRead(me.id, peer.id);
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [peer, messages.length]);

  if (!me) return null;

  const send = () => {
    if (!peer || !text.trim()) return;
    db_api.sendDm(me.id, peer.id, text.trim());
    setText('');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div className="card-base modal-spring w-full max-w-2xl mx-auto my-0 sm:my-8 sm:rounded-[22px] rounded-none overflow-hidden flex flex-col" style={{ height: 'min(80vh, 640px)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-soft">
          <h2 className="text-lg font-extrabold text-main">Личные сообщения</h2>
          <button onClick={onClose} className="text-dim hover:text-main"><X size={20} /></button>
        </div>

        <div className="flex flex-1 min-h-0">
          {/* dialog list */}
          <div className={`w-full sm:w-56 border-r border-soft overflow-y-auto ${peer ? 'hidden sm:block' : ''}`}>
            <div className="p-3">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-dim" />
                <input
                  className="input-field pl-9 pr-3 py-2 text-xs"
                  placeholder="Поиск по @username…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            {dialogs.map((u) => {
              const last = [...db.dms].filter((m) => m.dialog_key === db_api.dmDialogKey(me.id, u.id)).pop();
              const unread = db.dms.filter((m) => m.to_id === me.id && m.from_id === u.id && !m.read).length;
              const isSupport = u.id === SUPPORT_USER_ID;
              return (
                <button
                  key={u.id}
                  className={`w-full text-left px-3.5 py-2.5 hover:bg-accent-soft transition-colors flex items-start gap-2.5 ${peerId === u.id ? 'bg-accent-soft' : ''}`}
                  onClick={() => setPeerId(u.id)}
                >
                  <Avatar u={u} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-bold text-main truncate">{u.nickname}</span>
                      {isSupport && <BadgeCheck size={12} className="text-sky-400 shrink-0" />}
                      {unread > 0 && (
                        <span className="ml-auto text-[10px] font-bold text-white rounded-full px-1.5 py-0.5" style={{ background: 'var(--user-accent, var(--accent))' }}>{unread}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-dim truncate">{last?.body ?? 'Начните диалог'}</div>
                  </div>
                </button>
              );
            })}
            {dialogs.length === 0 && <div className="text-xs text-dim text-center py-6 px-3">Диалогов нет. Найдите игрока по @username или напишите в Техподдержку.</div>}
          </div>

          {/* chat */}
          <div className={`flex-1 flex flex-col min-w-0 ${peer ? '' : 'hidden sm:flex'}`}>
            {peer ? (
              <>
                <div className="flex items-center gap-2 p-3 border-b border-soft">
                  <button className="sm:hidden text-dim" onClick={() => setPeerId(null)}>←</button>
                  <Avatar u={peer} size={30} />
                  <button className="min-w-0 text-left" onClick={() => peer.id !== SUPPORT_USER_ID && onOpenProfile(peer)}>
                    <div className="text-sm font-bold text-main truncate flex items-center gap-1">
                      {peer.nickname}
                      {peer.id === SUPPORT_USER_ID && <BadgeCheck size={13} className="text-sky-400" />}
                    </div>
                    <div className="text-[11px] text-dim">@{peer.username}</div>
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                  {peer.id === SUPPORT_USER_ID && messages.length === 0 && (
                    <div className="card-base p-3 text-xs text-dim max-w-[85%]">
                      Привет! Это Техподдержка LinkFloW. Напишите ваш вопрос или обращение — модерация ответит здесь.
                    </div>
                  )}
                  {messages.map((m) => {
                    const mine = m.from_id === me.id;
                    return (
                      <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className="max-w-[85%] px-3.5 py-2 rounded-2xl text-sm leading-relaxed"
                          style={mine
                            ? { background: 'var(--user-accent, var(--accent))', color: '#fff' }
                            : { background: 'var(--card-hover)', color: 'var(--text)' }}
                        >
                          {m.body}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>
                <div className="p-3 border-t border-soft flex gap-2">
                  <input
                    className="input-field px-3.5 py-2.5 text-sm flex-1"
                    placeholder="Сообщение…"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && send()}
                  />
                  <button className="btn-accent px-4" onClick={send} aria-label="Отправить"><Send size={16} /></button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-dim">Выберите диалог</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Avatar({ u, size = 36 }: { u: User; size?: number }) {
  if (u.avatar) {
    return <img src={u.avatar} alt="" className="rounded-full object-cover shrink-0" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="rounded-full flex items-center justify-center text-white font-bold shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.4, background: u.id === SUPPORT_USER_ID ? '#0ea5e9' : 'var(--accent)' }}
    >
      {u.nickname[0]?.toUpperCase()}
    </span>
  );
}

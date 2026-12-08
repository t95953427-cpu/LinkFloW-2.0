import { useState } from 'react';
import { db_api, SUPPORT_USER_ID, type User, type Thread, type Comment, type Report } from '@/lib/db';
import { useSession, useUI } from '@/lib/store';
import { X, ShieldAlert, Check, Trash2, Flag, RefreshCw, Mail, Users, BarChart3, Search, Ban, Coins, BadgeCheck, Crown, Send } from 'lucide-react';

interface Props {
  threads: Thread[];
  comments: Comment[];
  profiles: Map<string, User>;
  onClose: () => void;
}

const VERDICT_LABEL: Record<string, string> = {
  toxic: 'Бан-ворды / оскорбления',
  spam: 'Спам / флуд',
  ads: 'Реклама / скам / ссылки',
  error: 'Ошибка ИИ — нужна проверка',
  rejected: 'Отклонено модератором',
  null: 'Жалоба игрока',
};

type Tab = 'queue' | 'players' | 'support' | 'stats';

export function AdminModal({ threads, comments, profiles, onClose }: Props) {
  const { profile, setProfile } = useSession();
  const { pushToast } = useUI();
  const [tab, setTab] = useState<Tab>('queue');
  const [, force] = useState(0);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const db = db_api.all();

  const refresh = () => force((n) => n + 1);

  const pendingAll = threads.length + comments.length;
  const openReports = db.reports.filter((r) => !r.resolved);

  const sendSupportNotice = (authorId: string, themeName: string) => {
    const author = db.users.find((u) => u.id === authorId);
    if (!author) return;
    db_api.sendDm(
      SUPPORT_USER_ID,
      author.id,
      `Привет! Твоё сообщение в теме "${themeName}" отправлено на ручную проверку модератору, так как ИИ заметил в нём запрещённые слова (бан-ворды) или нарушение правил. Обычные эмоции разрешены, но бан-ворды и оскорбления у нас под запретом!`
    );
  };

  const moderate = (type: 'thread' | 'comment', id: string, approve: boolean) => {
    const post = type === 'thread' ? threads.find((t) => t.id === id) : comments.find((c) => c.id === id);
    if (!post) return;
    if (approve) {
      if (type === 'thread') db_api.updateThread(id, { status: 'approved', mod_verdict: 'ok', mod_checked_at: new Date().toISOString() });
      else db_api.updateComment(id, { status: 'approved', mod_verdict: 'ok', mod_checked_at: new Date().toISOString() });
      db_api.addModLog(type, id, 'approved-by-admin');
      pushToast({ kind: 'info', title: 'Одобрено', body: 'Пост виден всем игрокам' });
    } else {
      if (type === 'thread') db_api.updateThread(id, { status: 'hidden' });
      else db_api.updateComment(id, { status: 'hidden' });
      const title = type === 'thread' ? (post as Thread).title : 'ваш комментарий';
      sendSupportNotice(post.author_id, title);
      db_api.addModLog(type, id, 'rejected-by-admin');
      pushToast({ kind: 'info', title: 'Удалено', body: 'Автор получил уведомление в ЛС' });
    }
    refresh();
  };

  const checkNow = async (type: 'thread' | 'comment', id: string) => {
    const post = type === 'thread' ? threads.find((t) => t.id === id) : comments.find((c) => c.id === id);
    if (!post) return;
    setCheckingId(id);
    try {
      const text = type === 'thread' ? `${(post as Thread).title}. ${(post as Thread).body}` : (post as Comment).body;
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/moderate-post`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, recheck: true }),
      });
      const json = await resp.json().catch(() => null);
      const verdict: string = json?.verdict ?? 'error';
      const checkedAt = new Date().toISOString();
      if (verdict === 'ok') {
        if (type === 'thread') db_api.updateThread(id, { status: 'approved', mod_verdict: 'ok', mod_checked_at: checkedAt });
        else db_api.updateComment(id, { status: 'approved', mod_verdict: 'ok', mod_checked_at: checkedAt });
        pushToast({ kind: 'info', title: 'ИИ одобрил пост' });
      } else {
        if (type === 'thread') db_api.updateThread(id, { mod_verdict: verdict as any, mod_checked_at: checkedAt });
        else db_api.updateComment(id, { mod_verdict: verdict as any, mod_checked_at: checkedAt });
        db_api.addModLog(type, id, verdict);
        pushToast({ kind: 'error', title: 'ИИ против', body: `Вердикт: ${verdict}` });
      }
    } catch {
      pushToast({ kind: 'error', title: 'ИИ недоступен', body: 'Попробуйте позже' });
    }
    setCheckingId(null);
    refresh();
  };

  const tabMeta: { id: Tab; label: string; icon: any; badge?: number }[] = [
    { id: 'queue', label: 'На проверке', icon: Flag, badge: pendingAll + openReports.length },
    { id: 'players', label: 'Игроки', icon: Users },
    { id: 'support', label: 'Чат Техподдержки', icon: Mail },
    { id: 'stats', label: 'Статистика', icon: BarChart3 },
  ];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-md p-0 sm:p-4 modal-fade" onClick={onClose}>
      <div className="card-base modal-spring w-full max-w-2xl mx-auto my-0 sm:my-8 sm:rounded-[22px] rounded-none p-5 sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-extrabold text-main flex items-center gap-2">
            <ShieldAlert size={20} className="text-red-400" /> Админ-панель
          </h2>
          <button onClick={onClose} className="text-dim hover:text-main active:scale-95 transition-transform"><X size={20} /></button>
        </div>

        <div className="relative flex gap-1 mb-5 p-1 rounded-2xl" style={{ background: 'var(--accent-soft)' }}>
          {tabMeta.map((t) => (
            <button
              key={t.id}
              className={`relative z-10 flex-1 flex items-center justify-center gap-1.5 px-2 py-2 text-xs font-semibold rounded-xl transition-colors ${tab === t.id ? 'text-main' : 'text-dim hover:text-main'}`}
              onClick={() => setTab(t.id)}
            >
              {tab === t.id && <span className="absolute inset-0 rounded-xl slide-indicator" style={{ background: 'var(--card)', border: '1px solid var(--border)' }} />}
              <span className="relative flex items-center gap-1.5">
                <t.icon size={13} /> {t.label}
                {!!t.badge && t.badge > 0 && (
                  <span className="text-[10px] font-bold text-white rounded-full px-1.5 py-0.5" style={{ background: '#ef4444' }}>{t.badge}</span>
                )}
              </span>
            </button>
          ))}
        </div>

        {tab === 'queue' && (
          <div className="space-y-4">
            <QueueSection
              threads={threads}
              comments={comments}
              reports={openReports}
              profiles={profiles}
              checkingId={checkingId}
              onApprove={moderate}
              onDelete={moderate}
              onCheck={checkNow}
              onResolveReport={(id) => { db_api.resolveReport(id); refresh(); }}
            />
          </div>
        )}

        {tab === 'players' && <PlayersTab db={db} refresh={refresh} pushToast={pushToast} me={profile as User} />}

        {tab === 'support' && <SupportTab me={profile as User} refresh={refresh} />}

        {tab === 'stats' && (
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Игроков', value: db.users.length, icon: Users },
              { label: 'Тем', value: db.threads.length, icon: Flag },
              { label: 'Ответов', value: db.comments.length, icon: Mail },
              { label: 'Заблокировано ИИ', value: db.threads.filter((t) => t.status === 'hidden').length + db.comments.filter((c) => c.status === 'hidden').length, icon: Ban },
              { label: 'Жалоб открыто', value: openReports.length, icon: Flag },
              { label: 'Проверок ИИ', value: db.modLog.length, icon: ShieldAlert },
            ].map((s) => (
              <div key={s.label} className="card-base p-4 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl flex items-center justify-center bg-accent-soft text-accent"><s.icon size={16} /></span>
                <div>
                  <div className="text-xl font-extrabold text-main leading-none">{s.value}</div>
                  <div className="text-[11px] text-dim mt-0.5">{s.label}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function QueueSection({ threads, comments, reports, profiles, checkingId, onApprove, onDelete, onCheck, onResolveReport }: {
  threads: Thread[];
  comments: Comment[];
  reports: Report[];
  profiles: Map<string, User>;
  checkingId: string | null;
  onApprove: (type: 'thread' | 'comment', id: string, approve: boolean) => void;
  onDelete: (type: 'thread' | 'comment', id: string, approve: boolean) => void;
  onCheck: (type: 'thread' | 'comment', id: string) => void;
  onResolveReport: (id: string) => void;
}) {
  return (
    <>
      {threads.length === 0 && comments.length === 0 && reports.length === 0 && (
        <div className="text-sm text-dim py-8 text-center">Очередь пуста — все посты проверены.</div>
      )}
      {threads.map((t) => (
        <QueueCard
          key={t.id}
          label={`ТЕМА · ${t.mod_verdict && t.mod_verdict !== 'ok' ? VERDICT_LABEL[t.mod_verdict] ?? t.mod_verdict : 'на проверке'}`}
          verdict={t.mod_verdict}
          author={profiles.get(t.author_id)?.nickname ?? '—'}
          username={profiles.get(t.author_id)?.username ?? ''}
          title={t.title}
          body={t.body}
          checking={checkingId === t.id}
          onCheck={() => onCheck('thread', t.id)}
          onApprove={() => onApprove('thread', t.id, true)}
          onDelete={() => onDelete('thread', t.id, false)}
        />
      ))}
      {comments.map((c) => (
        <QueueCard
          key={c.id}
          label={`КОММЕНТАРИЙ · ${c.mod_verdict && c.mod_verdict !== 'ok' ? VERDICT_LABEL[c.mod_verdict] ?? c.mod_verdict : 'на проверке'}`}
          verdict={c.mod_verdict}
          author={profiles.get(c.author_id)?.nickname ?? '—'}
          username={profiles.get(c.author_id)?.username ?? ''}
          title={null}
          body={c.body}
          checking={checkingId === c.id}
          onCheck={() => onCheck('comment', c.id)}
          onApprove={() => onApprove('comment', c.id, true)}
          onDelete={() => onDelete('comment', c.id, false)}
        />
      ))}
      {reports.map((r) => (
        <ReportCard key={r.id} report={r} profiles={profiles} onResolve={() => onResolveReport(r.id)} />
      ))}
    </>
  );
}

function QueueCard({ label, verdict, author, username, title, body, checking, onCheck, onApprove, onDelete }: {
  label: string; verdict: string | null; author: string; username: string; title: string | null; body: string;
  checking: boolean; onCheck: () => void; onApprove: () => void; onDelete: () => void;
}) {
  return (
    <div className="card-base p-4">
      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
        <span className="text-[11px] font-bold text-yellow-500">{label}</span>
        {verdict === 'error' && <span className="text-[10px] font-semibold text-red-400 bg-red-500/10 px-2 py-0.5 rounded-full">ИИ недоступен</span>}
        <span className="text-[11px] text-dim ml-auto">@{username}</span>
      </div>
      <div className="text-xs text-dim">{author}</div>
      {title && <div className="font-bold text-main text-sm mt-0.5">{title}</div>}
      <p className="text-xs text-dim mt-1 line-clamp-3">{body}</p>
      <div className="flex gap-2 mt-3 flex-wrap">
        <button className="btn-accent px-4 py-1.5 text-xs flex items-center gap-1 active:scale-95" onClick={onApprove}><Check size={13} /> Одобрить</button>
        <button className="px-4 py-1.5 text-xs rounded-xl border border-red-500/30 text-red-400 flex items-center gap-1 active:scale-95 transition-transform" onClick={onDelete}><Trash2 size={13} /> Удалить</button>
        <button className="px-4 py-1.5 text-xs rounded-xl border border-soft text-dim hover:text-main flex items-center gap-1 active:scale-95 transition-transform" disabled={checking} onClick={onCheck}>
          <RefreshCw size={13} className={checking ? 'animate-spin' : ''} /> Проверить через Qwen сейчас
        </button>
      </div>
    </div>
  );
}

function ReportCard({ report, profiles, onResolve }: { report: Report; profiles: Map<string, User>; onResolve: () => void }) {
  const db = db_api.all();
  const target = report.target_type === 'thread'
    ? db.threads.find((t) => t.id === report.target_id)
    : db.comments.find((c) => c.id === report.target_id);
  const reasonLabels: Record<Report['reason'], string> = {
    spam: 'Спам', ads: 'Реклама', toxic: 'Токсичность и оскорбления', other: 'Другое',
  };
  return (
    <div className="card-base p-4">
      <div className="flex items-center gap-2 mb-1.5">
        <Flag size={13} className="text-red-400" />
        <span className="text-[11px] font-bold text-red-400">{reasonLabels[report.reason]}</span>
        <span className="text-[11px] text-dim ml-auto">
          {profiles.get(report.reporter_id)?.nickname ?? '—'} → {report.target_type === 'thread' ? 'тема' : 'комментарий'}
        </span>
      </div>
      <p className="text-sm text-main">{target?.body?.slice(0, 200) ?? 'Содержимое удалено'}</p>
      {report.comment_text && <p className="text-xs text-dim mt-1">Комментарий: {report.comment_text}</p>}
      <button className="btn-accent px-4 py-1.5 text-xs mt-3 active:scale-95" onClick={onResolve}>Закрыть жалобу</button>
    </div>
  );
}

function PlayersTab({ db, refresh, pushToast, me }: { db: ReturnType<typeof db_api.all>; refresh: () => void; pushToast: (t: any) => void; me: User }) {
  const [q, setQ] = useState('');
  const query = q.replace(/^@/, '').toLowerCase();
  const users = db.users
    .filter((u) => !query || u.nickname.toLowerCase().includes(query) || u.username.toLowerCase().includes(query))
    .slice(0, 30);

  const patchUser = (id: string, patch: Partial<User>, msg: string) => {
    const u = db_api.updateUser(id, patch);
    if (u) { pushToast({ kind: 'coin', title: msg, body: `@${u.username}` }); refresh(); }
  };

  return (
    <div>
      <div className="relative mb-3">
        <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" />
        <input className="input-field pl-9 pr-3.5 py-2.5 text-sm" placeholder="Поиск по нику или @username…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
        {users.map((u) => {
          const banned = u.banned;
          const muted = !!u.muted_until && new Date(u.muted_until).getTime() > Date.now();
          const premium = u.purchases.includes('premium');
          return (
            <div key={u.id} className="card-base p-3">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="text-sm font-bold text-main">{u.nickname}</span>
                <span className="text-[11px] text-dim">@{u.username}</span>
                {u.role === 'admin' && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500/10 text-red-400">admin</span>}
                {u.status === 'verified' && <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent-soft text-accent">Проверенный</span>}
                {premium && <span className="text-[10px] px-2 py-0.5 rounded-full bg-yellow-400/15 text-yellow-500">Premium</span>}
                {banned && <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/15 text-red-400">Бан</span>}
                {muted && !banned && <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-400">Мут</span>}
                <span className="text-[11px] text-yellow-400 ml-auto font-bold">{u.coins} LP</span>
              </div>
              <div className="flex gap-1.5 flex-wrap">
                <button
                  className="chip px-2.5 py-1 text-[11px] flex items-center gap-1 active:scale-95"
                  onClick={() => patchUser(u.id, { status: u.status === 'verified' ? 'new' : 'verified' }, u.status === 'verified' ? 'Снят «Проверенный»' : 'Выдан «Проверенный»')}
                >
                  <BadgeCheck size={11} /> {u.status === 'verified' ? 'Снять проверку' : 'Проверенный'}
                </button>
                <button
                  className="chip px-2.5 py-1 text-[11px] flex items-center gap-1 active:scale-95"
                  onClick={() => patchUser(
                    u.id,
                    { purchases: premium ? u.purchases.filter((p) => p !== 'premium') : [...u.purchases, 'premium'] },
                    premium ? 'Premium снят' : 'Выдан Premium'
                  )}
                >
                  <Crown size={11} /> {premium ? 'Снять Premium' : 'Premium'}
                </button>
                <button
                  className="chip px-2.5 py-1 text-[11px] flex items-center gap-1 active:scale-95"
                  onClick={() => patchUser(u.id, { coins: u.coins + 100 }, '+100 LinkPoints')}
                >
                  <Coins size={11} /> +100 LP
                </button>
                <button
                  className={`chip px-2.5 py-1 text-[11px] flex items-center gap-1 active:scale-95 ${banned ? 'text-emerald-400' : 'text-red-400'}`}
                  onClick={() => patchUser(u.id, { banned: !banned }, banned ? 'Бан снят' : 'Аккаунт забанен')}
                >
                  <Ban size={11} /> {banned ? 'Разбанить' : 'Бан'}
                </button>
                <button
                  className="chip px-2.5 py-1 text-[11px] flex items-center gap-1 active:scale-95"
                  onClick={() => patchUser(u.id, { muted_until: muted ? null : new Date(Date.now() + 60 * 60_000).toISOString() }, muted ? 'Мут снят' : 'Мут на 1 час')}
                >
                  {muted ? 'Снять мут' : 'Мут 1ч'}
                </button>
              </div>
            </div>
          );
        })}
        {users.length === 0 && <div className="text-xs text-dim text-center py-6">Игроки не найдены</div>}
      </div>
    </div>
  );
}

function SupportTab({ me, refresh }: { me: User; refresh: () => void }) {
  const db = db_api.all();
  const dialogs = db_api.supportDialogs().filter((d) => d.userId !== SUPPORT_USER_ID);
  const [peerId, setPeerId] = useState<string | null>(dialogs[0]?.userId ?? null);
  const [text, setText] = useState('');
  const peer = db.users.find((u) => u.id === peerId) ?? null;

  const messages = peer
    ? db.dms.filter((m) => m.dialog_key === db_api.dmDialogKey(SUPPORT_USER_ID, peer.id)).sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at))
    : [];

  const reply = () => {
    if (!peer || !text.trim()) return;
    // ответ строго от лица Техподдержки, даже если пишет админ
    db_api.sendDm(SUPPORT_USER_ID, peer.id, text.trim());
    setText('');
    refresh();
  };

  return (
    <div className="flex gap-3" style={{ height: 380 }}>
      <div className="w-40 overflow-y-auto border-r border-soft pr-1">
        {dialogs.map((d) => {
          const u = db.users.find((x) => x.id === d.userId);
          if (!u) return null;
          return (
            <button key={u.id} className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition-colors ${peerId === u.id ? 'bg-accent-soft text-main' : 'text-dim hover:text-main'}`} onClick={() => setPeerId(u.id)}>
              <div className="font-bold truncate">{u.nickname}</div>
              <div className="text-[10px] truncate opacity-70">{d.last.body.slice(0, 40)}</div>
            </button>
          );
        })}
        {dialogs.length === 0 && <div className="text-xs text-dim p-3">Обращений нет</div>}
      </div>
      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex-1 overflow-y-auto space-y-2 p-1">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.from_id === SUPPORT_USER_ID ? 'justify-end' : 'justify-start'}`}>
              <div className="max-w-[85%] px-3 py-1.5 rounded-2xl text-xs" style={m.from_id === SUPPORT_USER_ID ? { background: '#0ea5e9', color: '#fff' } : { background: 'var(--card-hover)', color: 'var(--text)' }}>
                {m.body}
              </div>
            </div>
          ))}
          {!peer && <div className="text-xs text-dim text-center py-8">Выберите обращение</div>}
        </div>
        {peer && (
          <div className="flex gap-2 pt-2">
            <input className="input-field px-3 py-2 text-xs flex-1" placeholder="Ответ от Техподдержки…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && reply()} />
            <button className="btn-accent px-3 text-xs active:scale-95" onClick={reply}><Send size={13} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { db_api, onChange, SUPPORT_USER_ID, type User, type Thread, type Comment } from '@/lib/db';
import { useSession, useUI } from '@/lib/store';
import { isAdminUser } from '@/lib/types';
import type { Section } from '@/lib/types';
import { Header } from '@/components/Header';
import { WalletWidget } from '@/components/WalletWidget';
import { ThreadCard } from '@/components/ThreadCard';
import { ThreadModal } from '@/components/ThreadModal';
import { NewThreadModal } from '@/components/NewThreadModal';
import { ProfileModal } from '@/components/ProfileModal';
import { AuthModal } from '@/components/AuthModal';
import { SettingsModal } from '@/components/SettingsModal';
import { DmModal } from '@/components/DmModal';
import { AdminModal } from '@/components/AdminModal';
import { RulesGate } from '@/components/RulesGate';
import { Toasts } from '@/components/Toasts';
import { RULES, GAMES } from '@/lib/types';
import { MessageSquare, Users, ScrollText, Plus, Search, Bookmark, MessageCircle } from 'lucide-react';

type Tab = Section | 'rules' | 'bookmarks';
type Sort = 'new' | 'day' | 'noanswers';
type View =
  | { v: 'feed' }
  | { v: 'thread'; thread: Thread }
  | { v: 'profile'; profile: User }
  | { v: 'admin' };

export default function App() {
  const { profile, refreshProfile } = useSession();
  const { pushToast } = useUI();
  const [tab, setTab] = useState<Tab>('chat');
  const [gameFilter, setGameFilter] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('new');
  const [threads, setThreads] = useState<Thread[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [profiles, setProfiles] = useState<Map<string, User>>(new Map());
  const [view, setView] = useState<View>({ v: 'feed' });
  const [loading, setLoading] = useState(true);
  const [newThreadOpen, setNewThreadOpen] = useState(false);
  const [dmOpen, setDmOpen] = useState<false | { peerId?: string }>(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [rulesAccepted, setRulesAccepted] = useState(true);
  const [unread, setUnread] = useState(0);

  const loadAll = useCallback(() => {
    const db = db_api.all();
    setThreads([...db.threads]);
    setComments([...db.comments]);
    const map = new Map<string, User>();
    for (const u of db.users) map.set(u.id, u);
    setProfiles(map);
    setUnread(profile ? db_api.unreadCount(profile.id) : 0);
    setLoading(false);
  }, [profile]);

  useEffect(() => {
    const uid = profile?.id ?? localStorage.getItem('linkflow_rules_guest');
    setRulesAccepted(uid ? db_api.rulesAccepted(uid) : false);
    loadAll();
    return onChange(loadAll);  }, [loadAll, profile?.id]);

  // применение настроек внешнего вида: акцент, компактность, анимации
  useEffect(() => {
    const apply = () => {
      const accId = localStorage.getItem('linkflow_accent') || 'none';
      const hex = ({ none: '', violet: '#8B5CF6', emerald: '#10B981', pink: '#EC4899', orange: '#F97316' } as Record<string, string>)[accId] ?? '';
      // «Стандартный» = монохром: убираем переопределение, работают базовые ч/б токены
      if (hex) document.documentElement.style.setProperty('--user-accent', hex);
      else document.documentElement.style.removeProperty('--user-accent');
      document.documentElement.classList.toggle('compact-cards', localStorage.getItem('linkflow_compact') === '1');
      document.documentElement.classList.toggle('no-anim', localStorage.getItem('linkflow_anim') === '0');
    };
    apply();
    window.addEventListener('linkflow_accent_changed', apply);
    window.addEventListener('linkflow_settings_changed', apply);
    return () => {
      window.removeEventListener('linkflow_accent_changed', apply);
      window.removeEventListener('linkflow_settings_changed', apply);
    };
  }, []);

  // фоновая ИИ-модерация: один пост из очереди каждые 48 секунд (лимит ~1 запрос / 45 сек)
  useEffect(() => {
    let busy = false;
    const tick = async () => {
      if (busy || document.hidden) return;
      const oldest = db_api.oldestPending();
      if (!oldest) return;
      busy = true;
      const { type, post } = oldest;
      const isThread = type === 'thread';
      const text = isThread ? `${(post as Thread).title}. ${(post as Thread).body}` : (post as Comment).body;
      try {
        const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/moderate-post`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        });
        const json = await resp.json().catch(() => null);
        const verdict: string = json?.verdict ?? 'error';
        const checkedAt = new Date().toISOString();
        if (verdict === 'ok') {
          if (isThread) db_api.updateThread(post.id, { status: 'approved', mod_verdict: 'ok', mod_checked_at: checkedAt });
          else db_api.updateComment(post.id, { status: 'approved', mod_verdict: 'ok', mod_checked_at: checkedAt });
        } else {
          // ИИ не удаляет сам: пост остаётся скрытым «На проверке» и уходит в Админку
          if (isThread) db_api.updateThread(post.id, { status: 'pending', mod_verdict: verdict, mod_checked_at: checkedAt });
          else db_api.updateComment(post.id, { status: 'pending', mod_verdict: verdict, mod_checked_at: checkedAt });
          const author = db_api.all().users.find((u) => u.id === post.author_id);
          if (author) {
            const themeName = isThread ? (post as Thread).title : 'ваш комментарий';
            db_api.sendDm(
              SUPPORT_USER_ID,
              author.id,
              `Привет! Твоё сообщение в теме "${themeName}" отправлено на ручную проверку модератору, так как ИИ заметил в нём запрещённые слова (бан-ворды) или нарушение правил. Обычные эмоции разрешены, но бан-ворды и оскорбления у нас под запретом!`
            );
          }
          db_api.addModLog(type, post.id, verdict);
        }
      } catch {
        // сетевая ошибка: пост остаётся в очереди
      } finally {
        busy = false;
      }
    };
    const iv = setInterval(tick, 48_000);
    const t0 = setTimeout(tick, 3000);
    return () => { clearInterval(iv); clearTimeout(t0); };
  }, []);

  const withAuthor = (t: Thread): Thread & { author?: User } => ({ ...t, author: profiles.get(t.author_id) });
  const withAuthorC = (c: Comment): Comment & { author?: User } => ({ ...c, author: profiles.get(c.author_id) });

  const pendingCount = useMemo(
    () => threads.filter((t) => t.status !== 'approved').length
      + comments.filter((c) => c.status !== 'approved').length
      + db_api.all().reports.filter((r) => !r.resolved).length,
    [threads, comments]
  );

  const isAdmin = isAdminUser(profile);

  const visibleThreads = useMemo(() => {
    const me = profile;
    let list = threads
      .filter((t) => t.status === 'approved' || (me && (t.author_id === me.id || me.is_admin)))
      .filter((t) => (tab === 'bookmarks' ? me?.bookmarks.includes(t.id) : t.section === tab))
      .filter((t) => !gameFilter || t.game === gameFilter);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const uq = q.replace(/^@/, '');
      list = list.filter((t) => {
        const a = profiles.get(t.author_id);
        return (
          t.title.toLowerCase().includes(q)
          || t.body.toLowerCase().includes(q)
          || t.game.toLowerCase().includes(q)
          || (a && (a.nickname.toLowerCase().includes(q) || a.username.toLowerCase().includes(uq)))
        );
      });
    }
    return list.sort((a, b) => {
      const aPrem = profiles.get(a.author_id)?.purchases.includes('premium') ? 1 : 0;
      const bPrem = profiles.get(b.author_id)?.purchases.includes('premium') ? 1 : 0;
      if (aPrem !== bPrem) return bPrem - aPrem;
      if (sort === 'day') {
        const dayAgo = Date.now() - 86_400_000;
        const inDay = (t: Thread) => new Date(t.created_at).getTime() > dayAgo;
        const score = (t: Thread) => t.upvotes.length - t.downvotes.length + comments.filter((c) => c.thread_id === t.id).length * 2;
        if (inDay(a) !== inDay(b)) return inDay(a) ? -1 : 1;
        return score(b) - score(a) || +new Date(b.created_at) - +new Date(a.created_at);
      }
      if (sort === 'noanswers') {
        const cnt = (t: Thread) => comments.filter((c) => c.thread_id === t.id).length;
        return cnt(a) - cnt(b) || +new Date(b.created_at) - +new Date(a.created_at);
      }
      return +new Date(b.created_at) - +new Date(a.created_at);
    }).map(withAuthor);
  }, [threads, comments, tab, gameFilter, profiles, profile, search, sort]);

  const pendingPosts = useMemo(
    () => threads.filter((t) => t.status !== 'approved').map(withAuthor),
    [threads, profiles]
  );

  const commentCount = useCallback(
    (threadId: string) => comments.filter((c) => c.thread_id === threadId && c.status !== 'hidden').length,
    [comments]
  );

  const openProfile = (p: User) => setView({ v: 'profile', profile: p });
  const closeView = () => setView({ v: 'feed' });

  const tabs: { id: Tab; label: string; icon: any }[] = [
    { id: 'chat', label: 'Общение', icon: MessageSquare },
    { id: 'teammates', label: 'Поиск тиммейтов', icon: Users },
    { id: 'bookmarks', label: 'Закладки', icon: Bookmark },
    { id: 'rules', label: 'Правила', icon: ScrollText },
  ];

  return (
    <div className="min-h-screen bg-app">
      {!rulesAccepted && (
        <RulesGate
          onAccept={() => {
            const uid = profile?.id ?? 'guest';
            localStorage.setItem('linkflow_rules_guest', 'guest');
            db_api.acceptRules(uid);
            setRulesAccepted(true);
          }}
        />
      )}

      <Header
        onOpenProfile={() => profile && openProfile(profile)}
        onOpenAdmin={() => setView({ v: 'admin' })}
        onOpenDm={() => setDmOpen({})}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
        unread={unread}
        pendingCount={isAdmin ? pendingCount : 0}
        showAdmin={isAdmin}
      />

      <main className="max-w-6xl mx-auto px-4 py-5">
        <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              className={`chip flex items-center gap-1.5 px-4 py-2 text-sm font-medium ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              <t.icon size={14} /> {t.label}
            </button>
          ))}
        </div>

        {tab !== 'rules' && (
          <>
            <div className="flex gap-2 mb-3">
              <div className="relative flex-1 max-w-md">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" />
                <input
                  className="input-field pl-10 pr-3.5 py-2.5 text-sm"
                  placeholder="Поиск тем, текста, тегов, @username…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select className="input-field px-3 py-2.5 text-sm w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="new">Свежее</option>
                <option value="day">Популярное за день</option>
                <option value="noanswers">Без ответов</option>
              </select>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-2 mb-5">
              <button className={`chip px-3 py-1.5 text-xs ${gameFilter === null ? 'active' : ''}`} onClick={() => setGameFilter(null)}>
                Все игры
              </button>
              {GAMES.map((g) => (
                <button key={g} className={`chip px-3 py-1.5 text-xs ${gameFilter === g ? 'active' : ''}`} onClick={() => setGameFilter(g === gameFilter ? null : g)}>
                  {g}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 items-start">
              <div className="space-y-3 min-w-0">
                <button
                  className="btn-accent w-full sm:w-auto px-5 py-2.5 text-sm flex items-center justify-center gap-2"
                  onClick={() => (profile ? setNewThreadOpen(true) : setAuthOpen(true))}
                >
                  <Plus size={16} />
                  {tab === 'teammates' ? 'Найти тиммейтов' : 'Создать тему'}
                </button>

                {loading ? (
                  <div className="text-sm text-dim py-12 text-center">Загружаем форум…</div>
                ) : visibleThreads.length === 0 ? (
                  <div className="text-sm text-dim py-12 text-center card-base">
                    {tab === 'bookmarks' ? 'Закладок пока нет — жмите флажок «Сохранить» на темах.' : 'Тем пока нет — станьте первым!'}
                  </div>
                ) : (
                  visibleThreads.map((t: any, i: number) => (
                    <div key={t.id} className="stagger-item" style={{ animationDelay: `${Math.min(i * 60, 400)}ms` }}>
                      <ThreadCard
                        key={t.id}
                        thread={t}
                        commentCount={commentCount(t.id)}
                        premium={profiles.get(t.author_id)?.purchases.includes('premium') ?? false}
                        bookmarked={profile?.bookmarks.includes(t.id) ?? false}
                        score={t.upvotes.length - t.downvotes.length}
                        myVote={profile ? (t.upvotes.includes(profile.id) ? 1 : t.downvotes.includes(profile.id) ? -1 : 0) : 0}
                        onVote={(dir: 1 | -1) => {
                          if (!profile) { setAuthOpen(true); return; }
                          db_api.vote(profile.id, t.id, dir);
                          refreshProfile();
                        }}
                        onBookmark={() => {
                          if (!profile) { setAuthOpen(true); return; }
                          db_api.toggleBookmark(profile.id, t.id);
                          refreshProfile();
                        }}
                        onOpen={() => setView({ v: 'thread', thread: t })}
                      />
                    </div>
                  ))
                )}
              </div>

              <aside className="space-y-4 lg:sticky lg:top-20 hidden lg:block">
                {profile ? (
                  <WalletWidget />
                ) : (
                  <div className="card-base p-4 text-sm text-dim">
                    Войдите, чтобы копить LinkPoints, получать XP и писать в ЛС.
                  </div>
                )}
                <div className="card-base p-4">
                  <div className="flex items-center gap-2 mb-2 text-sm font-bold text-main">
                    <MessageCircle size={15} className="text-accent" /> Кратко о форуме
                  </div>
                  <p className="text-xs text-dim leading-relaxed">
                    LinkFloW — сообщество геймеров: обсуждайте игры, ищите тиммейтов, копите LinkPoints и качайте уровень.
                    Полные правила — в одноимённом разделе.
                  </p>
                </div>
              </aside>
            </div>

            {profile && (
              <div className="lg:hidden mt-5">
                <WalletWidget />
              </div>
            )}
          </>
        )}

        {tab === 'rules' && (
          <div className="card-base p-5 sm:p-7 max-w-3xl mx-auto">
            <h2 className="text-xl font-extrabold text-main mb-1">Правила сообщества</h2>
            <p className="text-xs text-dim mb-5">25 правил LinkFloW. Незнание правил не освобождает от ответственности.</p>
            <ol className="space-y-2.5">
              {RULES.map((rule, i) => (
                <li key={i} className="flex gap-3 text-sm leading-relaxed">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-accent-soft text-accent text-xs font-bold flex items-center justify-center mt-0.5">
                    {i + 1}
                  </span>
                  <span className="text-main">{rule}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </main>

      {view.v === 'thread' && view.thread && (
        <ThreadModal
          thread={withAuthor(view.thread) as any}
          comments={comments.map(withAuthorC) as any}
          onOpenProfile={openProfile}
          onClose={closeView}
        />
      )}
      {view.v === 'profile' && view.profile && (
        <ProfileModal
          profile={profiles.get(view.profile.id) ?? view.profile}
          threads={threads}
          comments={comments}
          onClose={closeView}
          onOpenDm={(peerId: string) => setDmOpen({ peerId })}
          onOpenProfile={openProfile}
        />
      )}
      {view.v === 'admin' && isAdmin && (
        <AdminModal
          threads={threads.filter((t) => t.status !== 'approved').map(withAuthor) as any}
          comments={comments.filter((c) => c.status !== 'approved').map(withAuthorC) as any}
          profiles={profiles}
          onClose={closeView}
        />
      )}

      {newThreadOpen && (
        <NewThreadModal initialSection={tab === 'teammates' ? 'teammates' : 'chat'} onClose={() => { setNewThreadOpen(false); loadAll(); }} />
      )}

      {dmOpen && profile && (
        <DmModal
          initialPeerId={dmOpen.peerId}
          onClose={() => setDmOpen(false)}
          onOpenProfile={openProfile}
        />
      )}

      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}

      <Toasts />
    </div>
  );
}

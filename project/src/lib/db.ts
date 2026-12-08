export type Section = 'chat' | 'teammates';

// ------------------------------------------------------------------
// Единая общая база LinkFloW в localStorage: все пользователи, посты, комментарии,
// аватарки, обложки, настройки и ЛС видны каждому браузеру/аккаунту.

export type PostStatus = 'pending' | 'approved' | 'hidden';
export type Presence = 'online' | 'ingame' | 'dnd';

export interface User {
  id: string;
  nickname: string;          // отображаемый ник
  username: string;          // уникальный @username (без @)
  email: string;
  password: string;
  avatar: string;            // base64 data-url или ''
  cover_image: string | null;
  cover_darken: number;
  status: 'new' | 'verified';
  is_admin: boolean;
  role: 'user' | 'admin';
  banned: boolean;
  muted_until: string | null;
  coins: number;
  xp: number;
  presence: Presence;
  online_visible: boolean;
  hide_from_newbies: boolean;
  dm_policy: 'all' | 'verified' | 'none';
  discord: string;
  telegram: string;
  bookmarks: string[];       // id тем
  reputation: number;
  voted_post_ids: string[];  // где уже голосовал (лайк/дизлайк)
  streak: number;
  last_bonus_at: string | null;
  last_post_at: string | null;
  purchases: string[];
  cosmetics: { nicknameGradient?: string; avatarFrame?: string; badge?: string };
  created_at: string;
}

export type ModVerdict = 'ok' | 'spam' | 'ads' | 'toxic' | 'error' | null;

export interface Thread {
  id: string;
  section: 'chat' | 'teammates';
  game: string;
  title: string;
  body: string;
  image: string | null;
  game_rank: string | null;
  play_time: string | null;
  microphone: string | null;
  contact: string | null;
  status: PostStatus;
  mod_verdict: ModVerdict;
  mod_checked_at: string | null;
  author_id: string;
  upvotes: string[];
  downvotes: string[];
  created_at: string;
}

export interface Comment {
  id: string;
  thread_id: string;
  parent_id: string | null;
  author_id: string;
  body: string;
  image: string | null;
  status: PostStatus;
  mod_verdict: ModVerdict;
  mod_checked_at: string | null;
  created_at: string;
}

export interface DmMessage {
  id: string;
  dialog_key: string;   // отсортированная пара "a|b" (userId | 'support')
  from_id: string;
  to_id: string;
  body: string;
  read: boolean;
  created_at: string;
}

export interface Report {
  id: string;
  target_type: 'thread' | 'comment';
  target_id: string;
  reporter_id: string;
  reason: 'spam' | 'ads' | 'toxic' | 'other';
  comment_text: string;
  resolved: boolean;
  created_at: string;
}

export interface ModLogEntry {
  id: string;
  post_type: 'thread' | 'comment';
  post_id: string;
  verdict: string;
  created_at: string;
}

const KEY = 'linkflow_db_v1';
const SESSION_KEY = 'linkflow_session_user_id';

interface Db {
  users: User[];
  threads: Thread[];
  comments: Comment[];
  dms: DmMessage[];
  reports: Report[];
  modLog: ModLogEntry[];
  rulesAcceptedBy: string[]; // userId | 'anon'
  seeded: boolean;
}

function emptyDb(): Db {
  return { users: [], threads: [], comments: [], dms: [], reports: [], modLog: [], rulesAcceptedBy: [], seeded: false };
}

// первый зарегистрированный пользователь локального режима получает права admin
function grantFirstAdmin(db: Db) {
  if (!db.users.length) return;
  if (!db.users.some((u) => u.is_admin || u.role === 'admin')) {
    db.users[0].is_admin = true;
    db.users[0].role = 'admin';
  }
}

let cache: Db | null = null;

function load(): Db {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Db;
      cache = { ...emptyDb(), ...parsed };
      return cache;
    }
  } catch { /* corrupted storage -> fresh */ }
  cache = emptyDb();
  return cache;
}

function save(db: Db) {
  cache = db;
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch { /* quota exceeded — просто не сохраняем эту правку */ }
  window.dispatchEvent(new CustomEvent('linkflow_db_changed'));
}

export function onChange(cb: () => void): () => void {
  const h = () => cb();
  window.addEventListener('linkflow_db_changed', h);
  return () => window.removeEventListener('linkflow_db_changed', h);
}

function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// ---------------------------------------------------------------- seed
const SUPPORT_ID = 'support-system-account';

function seed(db: Db) {
  if (db.seeded) return;
  const now = new Date();
  const iso = (minAgo: number) => new Date(now.getTime() - minAgo * 60000).toISOString();

  const mk = (n: string, un: string, em: string, days: number, coins: number, admin = false, verified = false): User => ({
    id: uid(), nickname: n, username: un, email: em, password: 'demo1234',
    avatar: '', cover_image: null, cover_darken: 35,
    status: verified ? 'verified' : 'new', is_admin: admin, role: admin ? 'admin' : 'user', banned: false, muted_until: null, coins, xp: days * 40,
    presence: 'online', online_visible: true, hide_from_newbies: false, dm_policy: 'all',
    discord: '', telegram: '', bookmarks: [], reputation: days * 2, voted_post_ids: [],
    streak: 1, last_bonus_at: null, last_post_at: null, purchases: [], cosmetics: {},
    created_at: iso(days * 1440),
  });

  db.users = [
    mk('LFWofficial', 'LFWofficial', 'lfw.official@linkflow.gg', 365, 9999, true, true),
    mk('AdminFlow', 'adminflow', 'admin@linkflow.gg', 60, 2400, true, true),
    mk('ShadowFox', 'shadowfox', 'fox@linkflow.gg', 40, 850, false, true),
    mk('NeoRampage', 'neorampage', 'neo@linkflow.gg', 25, 610, false, true),
    mk('PixelWitch', 'pixelwitch', 'pixel@linkflow.gg', 15, 430, false, true),
    mk('TankSpawn', 'tankspawn', 'tank@linkflow.gg', 8, 210),
    mk('QuickScope', 'quickscope', 'quick@linkflow.gg', 3, 90),
  ];
  const byName: Record<string, User> = {};
  for (const u of db.users) byName[u.nickname] = u;

  const t = (
    author: string, section: 'chat' | 'teammates', game: string, title: string, body: string,
    minAgo: number, votes: number, status: PostStatus = 'approved'
  ): Thread => {
    const up: string[] = [];
    const names = db.users.map((u) => u.nickname);
    for (let i = 0; i < votes % (names.length + 1); i++) up.push(db.users[i].id);
    return {
      id: uid(), section, game, title, body, image: null, game_rank: null, play_time: null,
      microphone: null, contact: null, status, mod_verdict: status === 'approved' ? 'ok' : null, mod_checked_at: status === 'approved' ? iso(minAgo) : null,
      author_id: byName[author].id,
      upvotes: up, downvotes: [], created_at: iso(minAgo),
    };
  };

  db.threads = [
    t('AdminFlow', 'chat', 'CS2', 'Гайд: ауги в премьере — новые смоки после патча', 'Разобрал карты и собрал рабочие ауги через дым на мид. Внутри — тайминги и точки, которые закрыли 90% выходов. Пишите в комменты, какие ещё карты разобрать.', 180, 4),
    t('ShadowFox', 'chat', 'Dota 2', 'Патч 7.40: кто пробовал нового героя на миде?', 'Собрал на него стак артефактов — урон смешной, но замесы тащит. Делитесь билдами.', 145, 3),
    t('NeoRampage', 'teammates', 'Valorant', 'Ищу пати на Radiant-rush, Immortal 2, микро есть', 'Катаем вечерами 18:00–23:00 МСК, связка Duelist+Controller занята. Нужен Initiator с головой.', 120, 5),
    t('PixelWitch', 'chat', 'Genshin Impact', 'Фарм реликвий: как не сойти с ума от смолы', 'Готовлю шпаргалку по маршрутам для быстрого фарма. Кто с кем фоном бегает?', 90, 2),
    t('TankSpawn', 'teammates', 'Minecraft', 'Приватный сервер 1.21, ищем 3-4 человека на长期 выживание', 'Ваниль, без вайпов, чат в Discord. Актив вечер/ночь.', 55, 3),
    t('QuickScope', 'chat', 'Apex Legends', 'Мой первый хайкилл-клип — опишите роуму', 'Играл от скима на Фрагглероке, финальный круг на зонах. Что поправить?', 30, 1),
  ];

  const c = (
    threadIdx: number, author: string, body: string, minAgo: number, parent: Comment | null = null
  ): Comment => {
    const cm: Comment = {
      id: uid(), thread_id: db.threads[threadIdx].id, parent_id: parent?.id ?? null,
      author_id: byName[author].id, body, image: null, status: 'approved', mod_verdict: 'ok', mod_checked_at: iso(minAgo), created_at: iso(minAgo),
    };
    db.comments.push(cm);
    return cm;
  };

  const r1 = c(0, 'ShadowFox', 'Взял на заметку, на Inferno работает идеально. Добавь тайминги для B-EXEC.', 170);
  c(0, 'NeoRampage', 'А на Mirage так же прокатит?', 160, r1);
  c(0, 'AdminFlow', 'На Mirage тайминги другие — скину продолжение гайда завтра.', 150, r1);
  c(1, 'PixelWitch', 'На миде он тащит, если собрать быстрый ретрит.', 140);
  c(2, 'QuickScope', 'Готов скинуться, мой ранг — Imm 1, микро есть. Напиши в ЛС.', 115);
  c(3, 'ShadowFox', 'Смола эндгейм — фарм ночью, когда смола капает в фон.', 85);
  c(4, 'AdminFlow', 'Отличная идея, закинул заявку в Discord из анкеты.', 50);
  c(5, 'NeoRampage', 'Роума норм, но на 0:42 лучше бaitить через дым.', 25);

  db.seeded = true;
}

// ---------------------------------------------------------------- helpers
export function stripAt(u: string) {
  return u.replace(/^@/, '').trim().toLowerCase();
}

export function isValidUsername(u: string) {
  return /^[a-zA-Z0-9_]{3,20}$/.test(u);
}

export function threadScore(t: Thread) {
  return t.upvotes.length - t.downvotes.length;
}

export function xpForLevel(xp: number) {
  // уровень N требует 100*(N-1)^1.35 XP; возвращаем {lvl, cur, need}
  let lvl = 1;
  while (xp >= 100 * Math.pow(lvl, 1.35)) {
    xp -= 100 * Math.pow(lvl, 1.35);
    lvl += 1;
  }
  const need = Math.round(100 * Math.pow(lvl, 1.35));
  return { lvl, cur: Math.round(xp), need };
}

export interface Achievement {
  id: string;
  title: string;
  desc: string;
  icon: string;
}

export function achievementsFor(u: User, threads: Thread[], comments: Comment[], drewCover: boolean, madeForm: boolean): Achievement[] {
  const myThreads = threads.filter((t) => t.author_id === u.id);
  const myComments = comments.filter((c) => c.author_id === u.id);
  const list: Achievement[] = [];
  if (myThreads.length >= 1) list.push({ id: 'first_blood', title: 'Первая кровь', desc: 'За 1-й пост', icon: '🩸' });
  if (myComments.length >= 10) list.push({ id: 'soul', title: 'Душа компании', desc: 'За 10 ответов', icon: '🎉' });
  if (drewCover) list.push({ id: 'artist', title: 'Художник', desc: 'За нарисованную обложку', icon: '🎨' });
  if (madeForm) list.push({ id: 'dream', title: 'Тиммейт мечты', desc: 'За анкету', icon: '🤝' });
  return list;
}

// ---------------------------------------------------------------- API
export const db_api = {
  all(): Db {
    const db = load();
    seed(db);
    return db;
  },

  rulesAccepted(userId: string): boolean {
    const db = load();
    return db.rulesAcceptedBy.includes(userId);
  },

  acceptRules(userId: string) {
    const db = load();
    if (!db.rulesAcceptedBy.includes(userId)) {
      db.rulesAcceptedBy.push(userId);
      save(db);
    }
  },

  // ---- auth
  register(nickname: string, username: string, email: string, password: string): { user?: User; error?: string } {
    const db = load();
    seed(db);
    const un = stripAt(username);
    const em = email.trim().toLowerCase();
    if (!/^[a-zA-Zа-яА-ЯёЁ0-9 _-]{2,24}$/.test(nickname)) return { error: 'Ник: 2–24 символа' };
    if (!isValidUsername(un)) return { error: 'ЮЗ: только латиница, цифры и _, 3–20 символов' };
    if (!/^\S+@\S+\.\S+$/.test(em)) return { error: 'Некорректный email' };
    if (password.length < 4) return { error: 'Пароль минимум 4 символа' };
    if (db.users.some((u) => stripAt(u.username) === un)) return { error: 'Этот @username уже занят' };
    if (db.users.some((u) => u.email.toLowerCase() === em)) return { error: 'Этот email уже зарегистрирован' };
    if (db.users.some((u) => u.nickname.toLowerCase() === nickname.trim().toLowerCase())) return { error: 'Этот никнейм уже занят' };
    grantFirstAdmin(db);
    const first = db.users.length === 0;
    const user: User = {
      id: uid(), nickname: nickname.trim(), username: un, email: em, password,
      avatar: '', cover_image: null, cover_darken: 35,
      status: 'new', is_admin: first, role: first ? 'admin' : 'user', banned: false, muted_until: null, coins: 50, xp: 0,
      presence: 'online', online_visible: true, hide_from_newbies: false, dm_policy: 'all',
      discord: '', telegram: '', bookmarks: [], reputation: 0, voted_post_ids: [],
      streak: 1, last_bonus_at: null, last_post_at: null, purchases: [], cosmetics: {},
      created_at: new Date().toISOString(),
    };
    db.users.push(user);
    save(db);
    return { user };
  },

  login(login: string, password: string): { user?: User; error?: string } {
    const db = load();
    seed(db);
    const q = stripAt(login);
    const em = login.trim().toLowerCase();
    const user = db.users.find((u) => stripAt(u.username) === q && u.password === password)
      || db.users.find((u) => u.email.toLowerCase() === em && u.password === password)
      || db.users.find((u) => u.nickname.toLowerCase() === login.trim().toLowerCase() && u.password === password);
    if (!user) return { error: 'Неверный @username/email или пароль' };
    return { user };
  },

  currentUser(): User | null {
    const id = localStorage.getItem(SESSION_KEY);
    if (!id) return null;
    const db = load();
    seed(db);
    return db.users.find((u) => u.id === id) ?? null;
  },

  setCurrent(id: string | null) {
    if (id) localStorage.setItem(SESSION_KEY, id);
    else localStorage.removeItem(SESSION_KEY);
    window.dispatchEvent(new CustomEvent('linkflow_db_changed'));
  },

  updateUser(id: string, patch: Partial<User>): User | null {
    const db = load();
    const i = db.users.findIndex((u) => u.id === id);
    if (i < 0) return null;
    // уникальность @username при смене
    if (patch.username) {
      const un = stripAt(patch.username);
      if (db.users.some((u) => u.id !== id && stripAt(u.username) === un)) return null;
      patch.username = un;
    }
    db.users[i] = { ...db.users[i], ...patch };
    grantFirstAdmin(db);
    save(db);
    return db.users[i];
  },

  findUserByLogin(login: string): User | null {
    const db = load();
    const q = stripAt(login);
    return db.users.find((u) => stripAt(u.username) === q || u.email.toLowerCase() === login.trim().toLowerCase()) ?? null;
  },

  // ---- threads / comments
  addThread(t: Omit<Thread, 'id' | 'created_at' | 'upvotes' | 'downvotes'>): Thread {
    const db = load();
    const thread: Thread = { ...t, id: uid(), upvotes: [], downvotes: [], created_at: new Date().toISOString() };
    db.threads.unshift(thread);
    save(db);
    return thread;
  },

  oldestPending(): { type: 'thread' | 'comment'; post: Thread | Comment } | null {
    const db = load();
    const pend = (x: Thread | Comment) => x.status === 'pending' && x.mod_checked_at === null;
    const t = db.threads.filter(pend).sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at))[0];
    const c = db.comments.filter(pend).sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at))[0];
    if (!t && !c) return null;
    if (!t) return { type: 'comment', post: c! };
    if (!c) return { type: 'thread', post: t! };
    return new Date(t.created_at) < new Date(c.created_at) ? { type: 'thread', post: t } : { type: 'comment', post: c };
  },

  updateThread(id: string, patch: Partial<Thread>) {
    const db = load();
    const i = db.threads.findIndex((x) => x.id === id);
    if (i >= 0) {
      db.threads[i] = { ...db.threads[i], ...patch };
      save(db);
    }
  },

  addComment(c: Omit<Comment, 'id' | 'created_at'>): Comment {
    const db = load();
    const cm: Comment = { ...c, id: uid(), created_at: new Date().toISOString() };
    db.comments.push(cm);
    save(db);
    return cm;
  },

  updateComment(id: string, patch: Partial<Comment>) {
    const db = load();
    const i = db.comments.findIndex((x) => x.id === id);
    if (i >= 0) {
      db.comments[i] = { ...db.comments[i], ...patch };
      save(db);
    }
  },

  // ---- gamification
  addXp(userId: string, amount: number): { user: User | null; leveledTo?: number } {
    const db = load();
    const i = db.users.findIndex((u) => u.id === userId);
    if (i < 0) return { user: null };
    const before = db.users[i];
    const beforeLvl = xpForLevel(before.xp).lvl;
    db.users[i] = { ...before, xp: before.xp + amount };
    const afterLvl = xpForLevel(db.users[i].xp).lvl;
    save(db);
    return { user: db.users[i], leveledTo: afterLvl > beforeLvl ? afterLvl : undefined };
  },

  isMuted(u: User): boolean {
    return !!u.muted_until && new Date(u.muted_until).getTime() > Date.now();
  },

  vote(userId: string, threadId: string, dir: 1 | -1): User | null {
    const db = load();
    const ti = db.threads.findIndex((t) => t.id === threadId);
    const ui = db.users.findIndex((u) => u.id === userId);
    if (ti < 0 || ui < 0) return null;
    const thread = db.threads[ti];
    const voter = db.users[ui];
    if (voter.voted_post_ids.includes(threadId)) return null;
    if (dir === 1) thread.upvotes.push(userId);
    else thread.downvotes.push(userId);
    voter.voted_post_ids.push(threadId);
    const ai = db.users.findIndex((u) => u.id === thread.author_id);
    if (ai >= 0) {
      db.users[ai].reputation += dir;
      if (dir === 1) db.users[ai].xp += 5;
    }
    save(db);
    return voter;
  },

  toggleBookmark(userId: string, threadId: string): User | null {
    const db = load();
    const ui = db.users.findIndex((u) => u.id === userId);
    if (ui < 0) return null;
    const u = db.users[ui];
    u.bookmarks = u.bookmarks.includes(threadId)
      ? u.bookmarks.filter((b) => b !== threadId)
      : [...u.bookmarks, threadId];
    save(db);
    return u;
  },

  // ---- DMs
  dmDialogKey(a: string, b: string) {
    return [a, b].sort().join('|');
  },

  sendDm(fromId: string, toId: string, body: string): DmMessage {
    const db = load();
    const msg: DmMessage = {
      id: uid(), dialog_key: db_api.dmDialogKey(fromId, toId), from_id: fromId, to_id: toId,
      body, read: false, created_at: new Date().toISOString(),
    };
    db.dms.push(msg);
    save(db);
    return msg;
  },

  markDialogRead(userId: string, otherId: string) {
    const db = load();
    const key = db_api.dmDialogKey(userId, otherId);
    let changed = false;
    for (const m of db.dms) {
      if (m.dialog_key === key && m.to_id === userId && !m.read) {
        m.read = true;
        changed = true;
      }
    }
    if (changed) save(db);
  },

  unreadCount(userId: string): number {
    const db = load();
    return db.dms.filter((m) => m.to_id === userId && !m.read).length;
  },

  // ---- reports
  addReport(r: Omit<Report, 'id' | 'created_at' | 'resolved'>): Report {
    const db = load();
    const rep: Report = { ...r, id: uid(), resolved: false, created_at: new Date().toISOString() };
    db.reports.push(rep);
    save(db);
    return rep;
  },

  resolveReport(id: string) {
    const db = load();
    const i = db.reports.findIndex((r) => r.id === id);
    if (i >= 0) {
      db.reports[i].resolved = true;
      save(db);
    }
  },

  addModLog(postType: 'thread' | 'comment', postId: string, verdict: string) {
    const db = load();
    db.modLog.push({ id: uid(), post_type: postType, post_id: postId, verdict, created_at: new Date().toISOString() });
    save(db);
  },

  // ---- comments for admin support chat: read all dialogs with support
  supportDialogs(): { userId: string; last: DmMessage }[] {
    const db = load();
    const map = new Map<string, DmMessage>();
    for (const m of db.dms) {
      if (m.from_id === SUPPORT_ID || m.to_id === SUPPORT_ID) {
        const other = m.from_id === SUPPORT_ID ? m.to_id : m.from_id;
        const prev = map.get(other);
        if (!prev || new Date(m.created_at) > new Date(prev.created_at)) map.set(other, m);
      }
    }
    return [...map.entries()].map(([userId, last]) => ({ userId, last }));
  },
};

export const SUPPORT_USER_ID = SUPPORT_ID;

export const SUPPORT_USER: User = {
  id: SUPPORT_ID,
  nickname: 'Техподдержка LinkFloW',
  username: 'support',
  email: 'support@linkflow.local',
  password: '',
  avatar: '',
  cover_image: null,
  cover_darken: 35,
  status: 'verified',
  is_admin: false,
  role: 'user',
  banned: false,
  muted_until: null,
  coins: 0,
  xp: 0,
  presence: 'online',
  online_visible: true,
  hide_from_newbies: false,
  dm_policy: 'all',
  discord: '',
  telegram: '',
  bookmarks: [],
  reputation: 0,
  voted_post_ids: [],
  streak: 0,
  last_bonus_at: null,
  last_post_at: null,
  purchases: [],
  cosmetics: {},
  created_at: '2026-01-01T00:00:00.000Z',
};

export const GAMES_FULL = [
  'CS2', 'Dota 2', 'Valorant', 'Minecraft', 'Roblox', 'Brawl Stars',
  'Genshin Impact', 'Fortnite', 'Apex Legends', 'GTA V', 'PUBG', 'Rust',
  'Standoff 2', 'League of Legends', 'Overwatch 2', 'Escape from Tarkov',
  'War Thunder', 'World of Tanks / Мир Танков', 'Deadlock', 'Terraria',
  'Among Us', 'Clash Royale', 'Zenless Zone Zero',
];

export const ACCENT_COLORS = [
  { id: 'none', hex: '', label: 'Стандартный' },
  { id: 'violet', hex: '#8B5CF6', label: 'Фиолетовый' },
  { id: 'emerald', hex: '#10B981', label: 'Изумрудный' },
  { id: 'pink', hex: '#EC4899', label: 'Неоново-розовый' },
  { id: 'orange', hex: '#F97316', label: 'Оранжевый' },
];

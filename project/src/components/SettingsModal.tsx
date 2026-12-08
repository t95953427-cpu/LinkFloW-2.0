import { useState } from 'react';
import { db_api, ACCENT_COLORS, type User } from '@/lib/db';
import { useSession, useUI } from '@/lib/store';
import { X, Palette, Lock, ShieldCheck } from 'lucide-react';

type Tab = 'look' | 'privacy' | 'security';

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { profile, setProfile } = useSession();
  const { pushToast } = useUI();
  const [tab, setTab] = useState<Tab>('look');

  if (!profile) return null;
  const me = profile as User;

  const patch = (p: Partial<User>) => {
    const u = db_api.updateUser(me.id, p);
    if (u) setProfile(u);
  };

  const [compact, setCompactState] = useState(localStorage.getItem('linkflow_compact') === '1');
  const [anim, setAnim] = useState(localStorage.getItem('linkflow_anim') !== '0');
  const [accent, setAccent] = useState(localStorage.getItem('linkflow_accent') || 'none');
  const [theme, setThemeState] = useState<'dark' | 'light'>(
    () => (localStorage.getItem('linkflow_theme') as 'dark' | 'light') || 'dark'
  );

  const setTheme = (t: 'dark' | 'light') => {
    setThemeState(t);
    document.documentElement.classList.toggle('light', t === 'light');
    localStorage.setItem('linkflow_theme', t);
  };
  const setAccentColor = (id: string) => {
    setAccent(id);
    localStorage.setItem('linkflow_accent', id);
    const hex = ACCENT_COLORS.find((a) => a.id === id)?.hex ?? '';
    if (hex) document.documentElement.style.setProperty('--user-accent', hex);
    else document.documentElement.style.removeProperty('--user-accent');
    window.dispatchEvent(new CustomEvent('linkflow_accent_changed'));
  };
  const setCompact = (v: boolean) => {
    setCompactState(v);
    localStorage.setItem('linkflow_compact', v ? '1' : '0');
    window.dispatchEvent(new CustomEvent('linkflow_settings_changed'));
  };
  const setAnimations = (v: boolean) => {
    setAnim(v);
    localStorage.setItem('linkflow_anim', v ? '1' : '0');
    document.documentElement.classList.toggle('no-anim', !v);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div className="card-base modal-spring w-full max-w-lg mx-auto my-0 sm:my-8 sm:rounded-[22px] rounded-none p-5 sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-extrabold text-main">Настройки</h2>
          <button onClick={onClose} className="text-dim hover:text-main"><X size={20} /></button>
        </div>

        <div className="flex gap-2 mb-5">
          {([
            ['look', 'Внешний вид', Palette],
            ['privacy', 'Приватность и ЛС', Lock],
            ['security', 'Безопасность', ShieldCheck],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              className={`chip px-3 py-1.5 text-xs flex items-center gap-1.5 ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>

        {tab === 'look' && (
          <div className="space-y-5">
            <Row label="Тёмная тема">
              <Toggle on={theme === 'dark'} onChange={(v) => setTheme(v ? 'dark' : 'light')} />
            </Row>
            <div>
              <div className="text-xs font-semibold text-dim mb-2">Акцентный цвет интерфейса</div>
              <div className="flex gap-2 flex-wrap">
                {ACCENT_COLORS.map((a) => (
                  <button
                    key={a.id}
                    title={a.label}
                    onClick={() => setAccentColor(a.id)}
                    className="w-9 h-9 rounded-full border-2 transition-transform hover:scale-110"
                    style={{ background: a.hex, borderColor: accent === a.id ? 'var(--text)' : 'transparent' }}
                  />
                ))}
              </div>
            </div>
            <Row label="Компактный режим карточек">
              <Toggle on={compact} onChange={setCompact} />
            </Row>
            <Row label="Анимации">
              <Toggle on={anim} onChange={setAnimations} />
            </Row>
          </div>
        )}

        {tab === 'privacy' && (
          <div className="space-y-5">
            <div>
              <div className="text-xs font-semibold text-dim mb-2">Кто может писать мне в ЛС</div>
              <div className="flex gap-2 flex-wrap">
                {([
                  ['all', 'Все игроки'],
                  ['verified', 'Только проверенные'],
                  ['none', 'Никто'],
                ] as const).map(([v, label]) => (
                  <button key={v} className={`chip px-3 py-1.5 text-xs ${me.dm_policy === v ? 'active' : ''}`} onClick={() => patch({ dm_policy: v })}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <Row label="Показывать мой онлайн-статус">
              <Toggle on={me.online_visible} onChange={(v) => patch({ online_visible: v })} />
            </Row>
            <Row label="Скрывать мои темы от новичков">
              <Toggle on={me.hide_from_newbies} onChange={(v) => patch({ hide_from_newbies: v })} />
            </Row>
          </div>
        )}

        {tab === 'security' && <SecurityTab me={me} pushToast={pushToast} patch={patch} />}
      </div>
    </div>
  );
}

function SecurityTab({ me, pushToast, patch }: { me: User; pushToast: (t: any) => void; patch: (p: Partial<User>) => void }) {
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [discord, setDiscord] = useState(me.discord);
  const [telegram, setTelegram] = useState(me.telegram);
  const [err, setErr] = useState('');

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="text-xs font-semibold text-dim">Смена пароля</div>
        <input className="input-field px-3.5 py-2.5 text-sm" type="password" placeholder="Текущий пароль" value={oldPass} onChange={(e) => setOldPass(e.target.value)} />
        <input className="input-field px-3.5 py-2.5 text-sm" type="password" placeholder="Новый пароль" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
        <button
          className="btn-accent w-full py-2.5 text-sm"
          onClick={() => {
            setErr('');
            if (me.password && oldPass !== me.password) { setErr('Текущий пароль неверен'); return; }
            if (newPass.length < 4) { setErr('Новый пароль минимум 4 символа'); return; }
            patch({ password: newPass });
            pushToast({ kind: 'coin', title: 'Пароль изменён' });
            setOldPass(''); setNewPass('');
          }}
        >
          Изменить пароль
        </button>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-semibold text-dim">Смена Email</div>
        <input className="input-field px-3.5 py-2.5 text-sm" type="email" placeholder={me.email} value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
        <button
          className="btn-accent w-full py-2.5 text-sm"
          onClick={() => {
            setErr('');
            if (!/^\S+@\S+\.\S+$/.test(newEmail.trim())) { setErr('Некорректный email'); return; }
            patch({ email: newEmail.trim().toLowerCase() });
            pushToast({ kind: 'coin', title: 'Email обновлён' });
            setNewEmail('');
          }}
        >
          Изменить Email
        </button>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-semibold text-dim">Привязка для анкет тиммейтов</div>
        <input className="input-field px-3.5 py-2.5 text-sm" placeholder="Discord: name#0000" value={discord} onChange={(e) => setDiscord(e.target.value)} />
        <input className="input-field px-3.5 py-2.5 text-sm" placeholder="Telegram: @name" value={telegram} onChange={(e) => setTelegram(e.target.value)} />
        <button
          className="btn-accent w-full py-2.5 text-sm"
          onClick={() => {
            patch({ discord: discord.trim(), telegram: telegram.trim() });
            pushToast({ kind: 'coin', title: 'Контакты сохранены', body: 'Теперь они подставляются в анкету' });
          }}
        >
          Сохранить контакты
        </button>
      </div>

      {err && <div className="text-xs text-red-400 bg-red-500/10 rounded-xl px-3 py-2">{err}</div>}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-main">{label}</span>
      {children}
    </div>
  );
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      className="w-11 h-6 rounded-full relative transition-colors shrink-0"
      style={{ background: on ? 'var(--user-accent, var(--accent))' : 'var(--border)' }}
      onClick={() => onChange(!on)}
    >
      <span
        className="absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all"
        style={{ left: on ? 22 : 2 }}
      />
    </button>
  );
}

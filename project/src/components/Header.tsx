import { useEffect, useState } from 'react';
import { db_api } from '@/lib/db';
import type { User } from '@/lib/db';
import { useSession } from '@/lib/store';
import { AuthModal } from './AuthModal';
import { Link2, Sun, Moon, Wallet, User as UserIcon, LogOut, ShieldAlert, Settings, Mail, BadgeCheck } from 'lucide-react';

export function Header({
  onOpenProfile,
  onOpenAdmin,
  onOpenDm,
  onOpenSettings,
  onOpenAuth,
  unread,
  pendingCount,
  showAdmin,
}: {
  onOpenProfile: () => void;
  onOpenAdmin: () => void;
  onOpenDm: () => void;
  onOpenSettings: () => void;
  onOpenAuth: () => void;
  unread: number;
  pendingCount: number;
  showAdmin: boolean;
}) {
  const { profile, setProfile } = useSession();
  const [theme, setTheme] = useState<'dark' | 'light'>(
    () => (localStorage.getItem('linkflow_theme') as 'dark' | 'light') || 'dark'
  );
  const [authOpen, setAuthOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light');
    localStorage.setItem('linkflow_theme', theme);
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'light' ? '#F8FAFC' : '#0B0D11');
  }, [theme]);

  // Акцентный цвет из настроек
  useEffect(() => {
    const saved = localStorage.getItem('linkflow_accent');
    if (saved) {
      const hex = { none: '', violet: '#8B5CF6', emerald: '#10B981', pink: '#EC4899', orange: '#F97316' }[saved as string] ?? '';
      if (hex) document.documentElement.style.setProperty('--user-accent', hex);
      else document.documentElement.style.removeProperty('--user-accent');
    }
  }, []);

  return (
    <>
      <header
        className="sticky top-0 z-40 backdrop-blur-md border-b border-soft"
        style={{ background: 'color-mix(in srgb, var(--bg) 80%, transparent)' }}
      >
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Link2 size={22} className="text-accent shrink-0" />
            <span className="font-extrabold text-lg tracking-tight text-main truncate">
              Link<span className="text-accent">FloW</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {profile && (
              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 card-base text-sm font-semibold">
                <Wallet size={15} className="text-yellow-400" />
                <span className="text-main">{profile.coins}</span>
                <span className="text-dim font-normal text-xs">LP</span>
              </div>
            )}

            {profile && (
              <button
                className="relative p-2 rounded-xl border border-soft text-dim hover:text-main transition-colors active:scale-95"
                onClick={onOpenDm}
                aria-label="Личные сообщения"
              >
                <Mail size={16} />
                {unread > 0 && (
                  <span
                    className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
                    style={{ background: '#ef4444' }}
                  >
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </button>
            )}

            {showAdmin && (
              <button
                className="relative flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 hover:text-red-300 transition-all active:scale-95"
                onClick={onOpenAdmin}
                aria-label="Админ-панель"
                title="Админ-панель"
              >
                <ShieldAlert size={16} />
                {pendingCount > 0 && (
                  <span
                    className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center pulse-soft"
                    style={{ background: '#ef4444' }}
                  >
                    {pendingCount > 9 ? '9+' : pendingCount}
                  </span>
                )}
              </button>
            )}

            <button
              className="p-2 rounded-xl border border-soft text-dim hover:text-main transition-all active:scale-95"
              onClick={onOpenSettings}
              aria-label="Настройки"
            >
              <Settings size={16} />
            </button>

            <button
              className="p-2 rounded-xl border border-soft text-dim hover:text-main transition-all active:scale-95"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Переключить тему"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            {profile ? (
              <div className="relative">
                <button
                  className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full border border-soft bg-card hover:border-accent transition-all active:scale-95"
                  onClick={() => setMenuOpen(!menuOpen)}
                >
                  <AvatarMini profile={profile} />
                  <span className="text-xs font-semibold text-main hidden sm:block max-w-[90px] truncate flex items-center gap-1">
                    {profile.nickname}
                    {showAdmin && <BadgeCheck size={12} className="text-sky-400 shrink-0" />}
                  </span>
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                    <div className="absolute right-0 mt-2 z-20 card-base py-1.5 w-52 shadow-xl menu-pop" style={{ borderRadius: 14 }}>
                      <button
                        className="w-full flex items-center gap-2 px-3.5 py-2 text-sm text-dim hover:text-main transition-colors"
                        onClick={() => { setMenuOpen(false); onOpenProfile(); }}
                      >
                        <UserIcon size={15} /> Профиль
                      </button>
                      <button
                        className="w-full flex items-center gap-2 px-3.5 py-2 text-sm text-dim hover:text-main transition-colors"
                        onClick={() => { setMenuOpen(false); onOpenDm(); }}
                      >
                        <Mail size={15} /> Сообщения
                        {unread > 0 && (
                          <span className="ml-auto text-[10px] font-bold text-white rounded-full px-1.5 py-0.5" style={{ background: '#ef4444' }}>
                            {unread > 9 ? '9+' : unread}
                          </span>
                        )}
                      </button>
                      {showAdmin && (
                        <button
                          className="w-full flex items-center gap-2 px-3.5 py-2 text-sm text-red-400 hover:text-red-300 transition-colors"
                          onClick={() => { setMenuOpen(false); onOpenAdmin(); }}
                        >
                          <ShieldAlert size={15} /> Админ-панель
                          {pendingCount > 0 && (
                            <span className="ml-auto text-[10px] font-bold text-white rounded-full px-1.5 py-0.5 pulse-soft" style={{ background: '#ef4444' }}>
                              {pendingCount}
                            </span>
                          )}
                        </button>
                      )}
                      <button
                        className="w-full flex items-center gap-2 px-3.5 py-2 text-sm text-dim hover:text-main transition-colors"
                        onClick={() => { setMenuOpen(false); onOpenSettings(); }}
                      >
                        <Settings size={15} /> Настройки
                      </button>
                      <button
                        className="w-full flex items-center gap-2 px-3.5 py-2 text-sm text-red-400 hover:text-red-300 transition-colors border-t border-soft mt-1 pt-2"
                        onClick={() => { setProfile(null); setMenuOpen(false); }}
                      >
                        <LogOut size={15} /> Выйти из аккаунта
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button className="btn-accent px-4 py-2 text-sm active:scale-95" onClick={() => setAuthOpen(true)}>
                Войти
              </button>
            )}
          </div>
        </div>
      </header>
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </>
  );
}

function AvatarMini({ profile }: { profile: User }) {
  if (profile.avatar) {
    return <img src={profile.avatar} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />;
  }
  return (
    <span
      className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
      style={{ background: profile.cosmetics?.nicknameGradient || 'var(--accent)' }}
    >
      {profile.nickname[0]?.toUpperCase()}
    </span>
  );
}


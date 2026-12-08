import { useState } from 'react';
import { db_api } from '@/lib/db';
import { useSession, useUI } from '@/lib/store';
import { X, Dices, ShieldCheck, AtSign } from 'lucide-react';

function randCaptcha() {
  const a = 2 + Math.floor(Math.random() * 8);
  const b = 2 + Math.floor(Math.random() * 8);
  return { a, b, answer: a + b };
}

export function AuthModal({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [nickname, setNickname] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cap, setCap] = useState(randCaptcha);
  const [capInput, setCapInput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { setProfile } = useSession();
  const { pushToast } = useUI();

  const submit = () => {
    setError('');
    if (!email.trim() || !password.trim()) {
      setError('Введите email и пароль');
      return;
    }
    setBusy(true);
    if (mode === 'register') {
      if (parseInt(capInput, 10) !== cap.answer) {
        setError('Капча решена неверно');
        setCap(randCaptcha());
        setBusy(false);
        return;
      }
      const res = db_api.register(nickname, username, email, password);
      if (res.error || !res.user) {
        setError(res.error ?? 'Не удалось создать аккаунт');
        setBusy(false);
        return;
      }
      db_api.setCurrent(res.user.id);
      setProfile(res.user);
      pushToast({ kind: 'coin', title: 'Добро пожаловать!', body: '+50 LinkPoints на счёт' });
      onClose();
    } else {
      const res = db_api.login(email, password);
      if (res.error || !res.user) {
        setError(res.error ?? 'Неверный логин или пароль');
        setBusy(false);
        return;
      }
      db_api.setCurrent(res.user.id);
      setProfile(res.user);
      pushToast({ kind: 'info', title: `С возвращением, ${res.user.nickname}!` });
      onClose();
    }
    setBusy(false);
  };

  const quickProvider = (provider: string) => {
    setMode('register');
    setNickname('');
    setUsername('');
    setEmail('');
    setPassword('');
    setError(`Быстрый вход через ${provider}: придумайте ник, @username и введите email — аккаунт будет создан сразу`);
  };

  return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md modal-fade" onClick={onClose}>
      <div className="card-base modal-spring w-full max-w-sm p-6 max-h-[90vh] overflow-y-auto" style={{ borderRadius: 22 }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-main">{mode === 'login' ? 'Вход' : 'Регистрация'}</h2>
          <button onClick={onClose} className="text-dim hover:text-main transition-colors"><X size={20} /></button>
        </div>

        <div className="space-y-3">
          {mode === 'register' && (
            <>
              <input className="input-field px-3.5 py-2.5 text-sm" placeholder="Никнейм (как вас видят)" value={nickname} onChange={(e) => setNickname(e.target.value)} />
              <div className="relative">
                <AtSign size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim" />
                <input className="input-field pl-9 pr-3.5 py-2.5 text-sm" placeholder="username — латиница, цифры, _" value={username} onChange={(e) => setUsername(e.target.value)} />
              </div>
            </>
          )}
          <input
            className="input-field px-3.5 py-2.5 text-sm"
            placeholder={mode === 'login' ? 'Email или @username' : 'Email'}
            type={mode === 'login' ? 'text' : 'email'}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input className="input-field px-3.5 py-2.5 text-sm" placeholder="Пароль" type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />

          {mode === 'register' && (
            <div className="flex items-center gap-2">
              <div className="px-3 py-2.5 rounded-xl text-sm font-bold select-none tracking-wide" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }} title="Сколько будет a + b?">
                {cap.a} + {cap.b} = ?
              </div>
              <input className="input-field px-3.5 py-2.5 text-sm flex-1" placeholder="Ответ" inputMode="numeric" value={capInput} onChange={(e) => setCapInput(e.target.value)} />
              <button className="p-2.5 rounded-xl border border-soft text-dim hover:text-main transition-colors" onClick={() => setCap(randCaptcha())} title="Другая капча">
                <Dices size={16} />
              </button>
            </div>
          )}

          {error && <div className="text-xs text-red-400 bg-red-500/10 rounded-xl px-3 py-2">{error}</div>}

          <button className="btn-accent w-full py-2.5 text-sm" disabled={busy} onClick={submit}>
            {busy ? 'Подождите…' : mode === 'login' ? 'Войти' : 'Создать аккаунт'}
          </button>

          <div className="flex items-center gap-2 pt-1">
            {['Google', 'GitHub', 'VK'].map((p) => (
              <button
                key={p}
                disabled={busy}
                onClick={() => quickProvider(p)}
                className="flex-1 py-2 rounded-xl border border-soft text-xs font-medium text-dim hover:text-main hover:border-accent transition-all"
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 pt-1 text-[11px] text-dim">
            <ShieldCheck size={12} />
            {mode === 'login' ? 'Нет аккаунта?' : 'Уже есть аккаунт?'}{' '}
            <button
              className="text-accent font-medium hover:underline"
              onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}
            >
              {mode === 'login' ? 'Зарегистрируйтесь' : 'Войдите'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

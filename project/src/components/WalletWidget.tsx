import { useEffect, useState } from 'react';
import { db_api, type User } from '@/lib/db';
import { useSession, useUI } from '@/lib/store';

const GOAL = 1000;

const SHOP_ITEMS = [
  { id: 'avatarFrame', title: 'Рамка аватара', price: 150, icon: SparklesIcon, grant: { avatarFrame: 'neon' } },
  { id: 'badge', title: 'Значок «Легенда»', price: 400, icon: BadgeIcon, grant: { badge: 'legend' } },
  { id: 'premium', title: 'Premium на 3 дня', price: 500, icon: CrownIcon, grant: { badge: 'premium' } },
] as const;

function SparklesIcon({ size }: { size?: number }) { return <span style={{ fontSize: size ?? 15 }}>✦</span>; }
function BadgeIcon({ size }: { size?: number }) { return <span style={{ fontSize: size ?? 15 }}>🏅</span>; }
function CrownIcon({ size }: { size?: number }) { return <span style={{ fontSize: size ?? 15 }}>👑</span>; }

function msUntilNextBonus(lastBonusAt: string | null): number {
  if (!lastBonusAt) return 0;
  const next = new Date(lastBonusAt).getTime() + 24 * 3600 * 1000;
  return Math.max(0, next - Date.now());
}

function fmt(ms: number) {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function WalletWidget() {
  const { profile, setProfile } = useSession();
  const { pushToast } = useUI();
  const [remaining, setRemaining] = useState(msUntilNextBonus(profile?.last_bonus_at ?? null));
  const [shopOpen, setShopOpen] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [coinFx, setCoinFx] = useState<{ id: number; amount: number } | null>(null);

  useEffect(() => {
    const t = setInterval(() => setRemaining(msUntilNextBonus(profile?.last_bonus_at ?? null)), 1000);
    return () => clearInterval(t);
  }, [profile?.last_bonus_at]);

  if (!profile) return null;

  const canClaim = remaining === 0;
  const progress = Math.min(100, (profile.coins % GOAL) / GOAL * 100);
  const toGoal = GOAL - (profile.coins % GOAL);

  const claim = () => {
    if (!canClaim || claiming) return;
    setClaiming(true);
    const now = new Date().toISOString();
    const newStreak = profile.streak + 1;
    const streakBonus = newStreak >= 3 ? 10 : 0;
    const earned = 25 + streakBonus;

    const u = db_api.updateUser(profile.id, { coins: profile.coins + earned, last_bonus_at: now, streak: newStreak });
    setClaiming(false);
    if (!u) {
      pushToast({ kind: 'error', title: 'Не удалось получить бонус', body: 'Попробуйте ещё раз' });
      return;
    }
    setProfile(u);
    setCoinFx({ id: Date.now(), amount: earned });
    pushToast({ kind: 'coin', title: streakBonus ? `Серия ${newStreak} дней!` : 'Ежедневный бонус', body: `+${earned} LinkPoints${streakBonus ? ' (включая +10 за серию)' : ''}` });
  };

  const buy = (item: typeof SHOP_ITEMS[number]) => {
    if (profile.coins < item.price) {
      pushToast({ kind: 'error', title: 'Не хватает LinkPoints', body: `Нужно ещё ${item.price - profile.coins} LP` });
      return;
    }
    if (item.id === 'premium' && profile.purchases.includes('premium')) {
      pushToast({ kind: 'info', title: 'Premium уже активен' });
      return;
    }
    const cosmetics = { ...profile.cosmetics, ...item.grant };
    const purchases = item.id === 'premium' ? profile.purchases : Array.from(new Set([...profile.purchases, item.id]));
    const u = db_api.updateUser(profile.id, { coins: profile.coins - item.price, cosmetics, purchases });
    if (!u) { pushToast({ kind: 'error', title: 'Покупка не удалась' }); return; }
    setProfile(u);
    pushToast({ kind: 'coin', title: 'Куплено!', body: item.title });
  };

  return (
    <div className="card-base p-4 overflow-hidden relative">
      {coinFx && (
        <span
          key={coinFx.id}
          className="coin-fly absolute right-6 top-8 text-sm font-extrabold text-yellow-400 pointer-events-none z-10"
          onAnimationEnd={() => setCoinFx(null)}
        >
          🪙 +{coinFx.amount} LP
        </span>
      )}
      <div className="relative">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-full flex items-center justify-center text-yellow-400" style={{ background: 'var(--accent-soft)' }}>●</span>
            <div>
              <div className="text-xs text-dim">Копилка</div>
              <div className="text-lg font-extrabold text-main leading-none coin-pop" key={profile.coins}>
                {profile.coins} <span className="text-xs font-semibold text-dim">LP</span>
              </div>
            </div>
          </div>
          <button
            className="p-2 rounded-xl border border-soft text-dim hover:text-accent transition-colors"
            onClick={() => setShopOpen(!shopOpen)}
            title="Магазин наград"
          >
            ✦
          </button>
        </div>

        <div className="mb-3">
          <div className="flex justify-between text-[11px] text-dim mb-1">
            <span>До цели {GOAL} LP</span>
            <span>ещё {toGoal} LP</span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--border)' }}>
            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${progress}%`, background: 'var(--text)' }} />
          </div>
        </div>

        <button
          className={`btn-accent w-full py-2.5 text-sm flex items-center justify-center gap-2 ${canClaim ? 'shimmer-btn' : ''}`}
          disabled={!canClaim || claiming}
          onClick={claim}
        >
          {canClaim ? (claiming ? 'Начисляем…' : 'Забрать ежедневный бонус') : `Через ${fmt(remaining)}`}
        </button>

        {shopOpen && (
          <div className="mt-3 space-y-1.5 fade-up">
            <div className="text-xs font-semibold text-dim mb-1">Магазин наград</div>
            {SHOP_ITEMS.map((item) => {
              const owned = item.id !== 'premium' && profile.purchases.includes(item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => buy(item)}
                  disabled={owned}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border border-soft text-left hover:border-accent transition-all disabled:opacity-40"
                >
                  <item.icon size={15} />
                  <span className="text-xs font-medium text-main flex-1">{item.title}</span>
                  {owned ? <span className="text-[11px] text-dim">Есть</span> : <span className="text-xs font-bold text-yellow-400">{item.price} LP</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

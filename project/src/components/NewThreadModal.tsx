import { useState } from 'react';
import { db_api, type Section } from '@/lib/db';
import { useSession, useUI } from '@/lib/store';
import { fileToDataUrl, validateImage } from './ReplyModal';
import { GAMES } from '@/lib/types';
import { X, Image as ImageIcon, Trash2, Users, MessageSquare } from 'lucide-react';

interface Props {
  initialSection: Section;
  onClose: () => void;
}

export function NewThreadModal({ initialSection, onClose }: Props) {
  const { profile, refreshProfile } = useSession();
  const { pushToast } = useUI();
  const [section, setSection] = useState<Section>(initialSection);
  const [game, setGame] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [rank, setRank] = useState('');
  const [playTime, setPlayTime] = useState('');
  const [mic, setMic] = useState<'Есть' | 'Нет'>('Есть');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!profile) return null;
  const verified = profile.status === 'verified';
  const limitMs = verified ? 3 * 60_000 : 10 * 60_000;
  const lastPost = profile.last_post_at ? new Date(profile.last_post_at).getTime() : 0;
  const waitLeft = Math.max(0, limitMs - (Date.now() - lastPost));
  const waitMin = Math.ceil(waitLeft / 60000);
  const LINK_RE = /https?:\/\/|www\.|\.(com|ru|net|org)\b/i;

  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    const err = validateImage(f);
    if (err) {
      pushToast({ kind: 'error', title: 'Изображение не принято', body: err });
      return;
    }
    setImage(await fileToDataUrl(f));
  };

  const submit = () => {
    setError('');
    if (!title.trim() || title.trim().length < 5) { setError('Заголовок минимум 5 символов'); return; }
    if (!body.trim()) { setError('Добавьте текст темы'); return; }
    if (section === 'teammates' && (!game || !rank.trim() || !playTime.trim() || !contact.trim())) {
      setError('Заполните анкету: игра, ранг, время и связь');
      return;
    }
    if (waitLeft > 0) {
      setError(verified ? `Анти­спам: следующий пост через ${waitMin} мин` : `Новичкам: 1 пост в 10 минут. Следующий через ${waitMin} мин`);
      return;
    }
    if (!verified && LINK_RE.test(body)) {
      setError('Новичкам ссылки публиковать нельзя — станьте «Проверенным»');
      return;
    }
    setBusy(true);
    // авто-подстановка Discord/Telegram из настроек
    const autoContact = !contact.trim() && (profile.discord || profile.telegram)
      ? [profile.telegram && `TG: ${profile.telegram}`, profile.discord && `DS: ${profile.discord}`].filter(Boolean).join(', ')
      : contact.trim();

    db_api.addThread({
      section,
      game: game || 'Общение',
      title: title.trim(),
      body: body.trim(),
      image,
      game_rank: section === 'teammates' ? rank.trim() : null,
      play_time: section === 'teammates' ? playTime.trim() : null,
      microphone: section === 'teammates' ? mic : null,
      contact: section === 'teammates' ? autoContact : null,
      status: 'pending',
      mod_verdict: null,
      mod_checked_at: null,
      author_id: profile.id,
    });
    // XP за тему + ачивка «Тиммейт мечты» через саму анкету
    db_api.addXp(profile.id, 25);
    db_api.updateUser(profile.id, { coins: profile.coins + 5, last_post_at: new Date().toISOString() });
    pushToast({ kind: 'info', title: 'Тема создана', body: '+5 LP · +25 XP · на проверке ИИ' });
    refreshProfile();
    setBusy(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 overflow-y-auto" onClick={onClose}>
      <div className="card-base modal-spring w-full max-w-lg p-5 sm:rounded-[22px] rounded-b-none my-0 sm:my-8 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-main">Новая тема</h3>
          <button onClick={onClose} className="text-dim hover:text-main"><X size={18} /></button>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-3">
          <button
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border text-sm font-medium transition-all ${section === 'chat' ? 'border-accent bg-accent-soft text-accent' : 'border-soft text-dim'}`}
            onClick={() => setSection('chat')}
          >
            <MessageSquare size={14} /> Общение
          </button>
          <button
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border text-sm font-medium transition-all ${section === 'teammates' ? 'border-accent bg-accent-soft text-accent' : 'border-soft text-dim'}`}
            onClick={() => setSection('teammates')}
          >
            <Users size={14} /> Поиск тиммейтов
          </button>
        </div>

        <div className="space-y-3">
          <select className="input-field px-3.5 py-2.5 text-sm" value={game} onChange={(e) => setGame(e.target.value)}>
            <option value="">{section === 'teammates' ? 'Игра *' : 'Игра (необязательно)'}</option>
            {GAMES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>

          <input className="input-field px-3.5 py-2.5 text-sm" placeholder="Заголовок темы" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea className="input-field p-3 text-sm min-h-[110px] resize-none" placeholder="Текст темы…" value={body} onChange={(e) => setBody(e.target.value)} />

          {section === 'teammates' && (
            <div className="space-y-3 p-3.5 rounded-2xl border border-soft bg-accent-soft/40 fade-up">
              <div className="text-xs font-bold text-accent">Анкета тиммейта</div>
              <input className="input-field px-3.5 py-2.5 text-sm" placeholder="Ранг / Уровень (например, Divine 2)" value={rank} onChange={(e) => setRank(e.target.value)} />
              <input className="input-field px-3.5 py-2.5 text-sm" placeholder="Удобное время (18:00–22:00 МСК)" value={playTime} onChange={(e) => setPlayTime(e.target.value)} />
              <div className="flex gap-2">
                {(['Есть', 'Нет'] as const).map((m) => (
                  <button key={m}
                    className={`flex-1 py-2 rounded-xl border text-sm font-medium transition-all ${mic === m ? 'border-accent bg-accent-soft text-accent' : 'border-soft text-dim'}`}
                    onClick={() => setMic(m)}>
                    Микрофон: {m}
                  </button>
                ))}
              </div>
              <input className="input-field px-3.5 py-2.5 text-sm" placeholder={profile.discord || profile.telegram ? `Связь (пусто = ${profile.telegram || profile.discord})` : 'Связь: Discord / Telegram / ID в игре'} value={contact} onChange={(e) => setContact(e.target.value)} />
            </div>
          )}

          {image && (
            <div className="relative inline-block">
              <img src={image} alt="" className="rounded-xl max-h-40" />
              <button className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-black/60 text-white" onClick={() => setImage(null)}>
                <Trash2 size={14} />
              </button>
            </div>
          )}

          {error && <div className="text-xs text-red-400 bg-red-500/10 rounded-xl px-3 py-2">{error}</div>}

          <div className="flex items-center justify-between">
            <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" hidden id="nt-file" onChange={(e) => pickFile(e.target.files?.[0])} />
            <button className="flex items-center gap-1.5 text-xs text-dim hover:text-accent transition-colors" onClick={() => document.getElementById('nt-file')?.click()}>
              <ImageIcon size={15} /> Прикрепить картинку
            </button>
            <button className="btn-accent px-5 py-2 text-sm" disabled={busy} onClick={submit}>
              {busy ? 'Публикуем…' : 'Опубликовать'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

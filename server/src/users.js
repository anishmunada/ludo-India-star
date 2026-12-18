// User profiles, daily reward, shop catalog and achievements.
import { createHash, randomBytes, randomUUID } from 'node:crypto';

export const hashToken = (t) => createHash('sha256').update(String(t)).digest('hex');

export const CATALOG = [
  { id: 'av_lion', type: 'avatar', name: 'Lion', icon: '🦁', price: 0 },
  { id: 'av_smile', type: 'avatar', name: 'Smiley', icon: '😀', price: 0 },
  { id: 'av_cool', type: 'avatar', name: 'Cool', icon: '😎', price: 0 },
  { id: 'av_tiger', type: 'avatar', name: 'Tiger', icon: '🐯', price: 0 },
  { id: 'av_fox', type: 'avatar', name: 'Fox', icon: '🦊', price: 200 },
  { id: 'av_panda', type: 'avatar', name: 'Panda', icon: '🐼', price: 200 },
  { id: 'av_unicorn', type: 'avatar', name: 'Unicorn', icon: '🦄', price: 500 },
  { id: 'av_rocket', type: 'avatar', name: 'Rocket', icon: '🚀', price: 700 },
  { id: 'av_dragon', type: 'avatar', name: 'Dragon', icon: '🐲', price: 900 },
  { id: 'av_crown', type: 'avatar', name: 'Crown', icon: '👑', price: 1500 },
  { id: 'th_classic', type: 'theme', name: 'Classic board', icon: '🎲', price: 0 },
  { id: 'th_ocean', type: 'theme', name: 'Ocean board', icon: '🌊', price: 400 },
  { id: 'th_sunset', type: 'theme', name: 'Sunset board', icon: '🌅', price: 600 },
  { id: 'th_midnight', type: 'theme', name: 'Midnight board', icon: '🌙', price: 800 },
];
const FREE = CATALOG.filter((c) => c.price === 0).map((c) => c.id);

export const BADGES = [
  { id: 'first_game', name: 'First roll', icon: '🎲', desc: 'Finish your first game', test: (u) => u.stats.played >= 1 },
  { id: 'first_win', name: 'Winner', icon: '🏆', desc: 'Win a game', test: (u) => u.stats.won >= 1 },
  { id: 'win_5', name: 'Champion', icon: '🥇', desc: 'Win 5 games', test: (u) => u.stats.won >= 5 },
  { id: 'win_25', name: 'Ludo master', icon: '👑', desc: 'Win 25 games', test: (u) => u.stats.won >= 25 },
  { id: 'hunter', name: 'Token hunter', icon: '🎯', desc: 'Cut 10 opponent tokens', test: (u) => u.stats.captures >= 10 },
  { id: 'sharp', name: 'Sharpshooter', icon: '💥', desc: 'Cut 50 opponent tokens', test: (u) => u.stats.captures >= 50 },
  { id: 'veteran', name: 'Veteran', icon: '🛡️', desc: 'Play 25 games', test: (u) => u.stats.played >= 25 },
  { id: 'level_5', name: 'Rising star', icon: '⭐', desc: 'Reach level 5', test: (u) => levelOf(u.xp) >= 5 },
  { id: 'streak_3', name: 'Regular', icon: '🔥', desc: '3-day login streak', test: (u) => u.streak >= 3 },
];
const BADGE_COINS = 25;

export const levelOf = (xp) => 1 + Math.floor(Math.sqrt(xp / 60));
export const xpForLevel = (l) => (l - 1) ** 2 * 60;

export const DAILY = [50, 75, 100, 150, 200, 300, 500];
const dayKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const yesterdayKey = () => dayKey(Date.now() - 864e5);

export function cleanName(raw, fallback = 'Player') {
  const s = String(raw ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return s.length >= 2 ? s : fallback;
}

export async function createGuest(store, name, avatar) {
  const secret = randomBytes(24).toString('hex');
  const user = {
    id: randomUUID().slice(0, 12),
    tokenHash: hashToken(secret),
    name: cleanName(name, 'Guest' + Math.floor(1000 + Math.random() * 9000)),
    avatar: 'av_lion',
    theme: 'th_classic',
    coins: 200, xp: 0, streak: 0, lastDaily: null,
    inventory: [...FREE], badges: [],
    stats: { played: 0, won: 0, captures: 0, tokensHome: 0 },
    createdAt: Date.now(),
  };
  if (CATALOG.some((c) => c.id === avatar)) user.avatar = avatar;
  await store.saveUser(user);
  return { user, secret };
}

export const publicUser = (u) => ({
  id: u.id, name: u.name, avatar: u.avatar, theme: u.theme, coins: u.coins, xp: u.xp,
  level: levelOf(u.xp), levelFloor: xpForLevel(levelOf(u.xp)), levelNext: xpForLevel(levelOf(u.xp) + 1),
  streak: u.streak, inventory: u.inventory, badges: u.badges, stats: u.stats,
  dailyReady: u.lastDaily !== dayKey(), dailyDay: nextDailyDay(u),
});
const nextDailyDay = (u) => (u.lastDaily === dayKey() ? u.streak : u.lastDaily === yesterdayKey() ? u.streak + 1 : 1);

export async function claimDaily(store, user) {
  if (user.lastDaily === dayKey()) throw new Error('Already claimed today. Come back tomorrow!');
  user.streak = nextDailyDay(user);
  user.lastDaily = dayKey();
  const coins = DAILY[(user.streak - 1) % DAILY.length];
  user.coins += coins;
  const badges = awardBadges(user);
  await store.saveUser(user);
  return { coins, streak: user.streak, badges };
}

export function awardBadges(user) {
  const fresh = [];
  for (const b of BADGES) {
    if (!user.badges.includes(b.id) && b.test(user)) { user.badges.push(b.id); user.coins += BADGE_COINS; fresh.push(b.id); }
  }
  return fresh;
}

/** Adds XP, pays a level-up bonus, returns { levelUp } */
export function addXp(user, xp) {
  const before = levelOf(user.xp);
  user.xp += xp;
  const after = levelOf(user.xp);
  let levelUp = null;
  if (after > before) { const bonus = 50 * after; user.coins += bonus; levelUp = { level: after, bonus }; }
  return levelUp;
}

export async function buyItem(store, user, itemId) {
  const item = CATALOG.find((c) => c.id === itemId);
  if (!item) throw new Error('Unknown item');
  if (user.inventory.includes(itemId)) throw new Error('You already own this');
  if (user.coins < item.price) throw new Error('Not enough coins');
  user.coins -= item.price;
  user.inventory.push(itemId);
  await store.saveUser(user);
}

export async function updateProfile(store, user, { name, avatar, theme }) {
  if (name !== undefined) user.name = cleanName(name, user.name);
  if (avatar !== undefined) { if (!user.inventory.includes(avatar)) throw new Error('Avatar not owned'); user.avatar = avatar; }
  if (theme !== undefined) { if (!user.inventory.includes(theme)) throw new Error('Theme not owned'); user.theme = theme; }
  await store.saveUser(user);
}

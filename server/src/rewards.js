// Settles a finished game: stats, coins (virtual only), XP, badges, history.
import { randomUUID } from 'node:crypto';
import { addXp, awardBadges } from './users.js';
import { HOME } from './engine.js';

const COINS = { 2: [80, 10], 3: [100, 40, 10], 4: [120, 60, 25, 10] };

export async function settleGame(store, room) {
  const g = room.game;
  const n = g.players.length;
  const rewards = {};
  const userIds = new Set();
  if (room.hostUserId) userIds.add(room.hostUserId);

  for (let i = 0; i < room.slots.length; i++) {
    const s = room.slots[i];
    if (!s.userId) continue; // bots have no userId; humans who left keep theirs
    userIds.add(s.userId);
    const user = await store.getUser(s.userId);
    if (!user) continue;
    const pl = g.players[i];
    const won = pl.rank === 1;
    let coins = 0, xp = 10;
    if (room.mode === 'ai') { coins = won ? 30 : 5; xp = won ? 30 : 10; }
    else if (room.mode !== 'local') {
      coins = (COINS[n] || [])[pl.rank - 1] ?? 0;
      xp = won ? 50 : 15 + (n - pl.rank) * 5;
    }
    if (s.left) { coins = 0; xp = 0; }
    user.stats.played++;
    if (won) user.stats.won++;
    user.stats.captures += pl.captures;
    user.stats.tokensHome += pl.tokens.filter((t) => t === HOME).length;
    user.coins += coins;
    const levelUp = addXp(user, xp);
    const badges = awardBadges(user);
    await store.saveUser(user);
    rewards[s.userId] = { coins, xp, levelUp, badges, rank: pl.rank };
  }

  const ranking = g.winners.map((pi) => ({ player: pi, rank: g.players[pi].rank }));
  await store.addGame({
    id: randomUUID().slice(0, 10), endedAt: Date.now(), mode: room.mode, size: n,
    durationSec: Math.round((Date.now() - room.startedAt) / 1000), moves: g.moves,
    userIds: [...userIds],
    players: room.slots.map((s, i) => ({ name: s.name, avatar: s.avatar, color: s.color, rank: g.players[i].rank, isBot: s.isBot && !s.left, userId: s.userId || null })),
    winner: room.slots[g.winners[0]]?.name,
  });
  return { ranking, rewards };
}

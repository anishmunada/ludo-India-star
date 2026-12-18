// Persistence layer. Default: a JSON file (zero setup). Set MONGODB_URI to use MongoDB.
// Both implement the same async interface.
import fs from 'node:fs';
import path from 'node:path';

class FileStore {
  constructor(file) {
    this.file = file;
    this.db = { users: {}, games: [] };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.existsSync(file)) {
      try { this.db = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.error('db read failed, starting empty', e.message); }
    }
    this.byHash = new Map(Object.values(this.db.users).map((u) => [u.tokenHash, u.id]));
    this.timer = null;
  }
  persist() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      const tmp = this.file + '.tmp';
      fs.writeFile(tmp, JSON.stringify(this.db), (err) => { if (!err) fs.rename(tmp, this.file, () => {}); });
    }, 400);
  }
  async init() {}
  async getUser(id) { return this.db.users[id] || null; }
  async findByTokenHash(h) { const id = this.byHash.get(h); return id ? this.db.users[id] : null; }
  async saveUser(u) { this.db.users[u.id] = u; this.byHash.set(u.tokenHash, u.id); this.persist(); }
  async topUsers(n) {
    return Object.values(this.db.users)
      .sort((a, b) => b.stats.won - a.stats.won || b.xp - a.xp).slice(0, n);
  }
  async addGame(g) { this.db.games.push(g); if (this.db.games.length > 5000) this.db.games.shift(); this.persist(); }
  async gamesFor(userId, n) {
    const out = [];
    for (let i = this.db.games.length - 1; i >= 0 && out.length < n; i--) if (this.db.games[i].userIds.includes(userId)) out.push(this.db.games[i]);
    return out;
  }
  async close() { clearTimeout(this.timer); fs.writeFileSync(this.file, JSON.stringify(this.db)); }
}

class MongoStore {
  constructor(uri) { this.uri = uri; }
  async init() {
    const { MongoClient } = await import('mongodb');
    this.client = new MongoClient(this.uri);
    await this.client.connect();
    const db = this.client.db(process.env.MONGODB_DB || 'ludo_india_star');
    this.users = db.collection('users');
    this.games = db.collection('games');
    await this.users.createIndex({ id: 1 }, { unique: true });
    await this.users.createIndex({ tokenHash: 1 });
    await this.users.createIndex({ 'stats.won': -1, xp: -1 });
    await this.games.createIndex({ userIds: 1, endedAt: -1 });
  }
  async getUser(id) { return this.users.findOne({ id }, { projection: { _id: 0 } }); }
  async findByTokenHash(tokenHash) { return this.users.findOne({ tokenHash }, { projection: { _id: 0 } }); }
  async saveUser(u) { await this.users.replaceOne({ id: u.id }, u, { upsert: true }); }
  async topUsers(n) { return this.users.find({}, { projection: { _id: 0 } }).sort({ 'stats.won': -1, xp: -1 }).limit(n).toArray(); }
  async addGame(g) { await this.games.insertOne({ ...g }); }
  async gamesFor(userId, n) { return this.games.find({ userIds: userId }, { projection: { _id: 0 } }).sort({ endedAt: -1 }).limit(n).toArray(); }
  async close() { await this.client.close(); }
}

export async function openStore() {
  const s = process.env.MONGODB_URI ? new MongoStore(process.env.MONGODB_URI) : new FileStore(process.env.DATA_FILE || path.resolve('data/db.json'));
  await s.init();
  console.log(process.env.MONGODB_URI ? 'Store: MongoDB' : 'Store: JSON file');
  return s;
}

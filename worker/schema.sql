-- A copy of the chain, for speed. Everything here can be rebuilt by the indexer except
-- push_subscriptions, arrivals and ticks.
CREATE TABLE IF NOT EXISTS players (player TEXT PRIMARY KEY, name TEXT NOT NULL, club INTEGER NOT NULL DEFAULT 0, vault TEXT, division INTEGER, accepting INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS players_club ON players (club);
CREATE TABLE IF NOT EXISTS seasons (season INTEGER PRIMARY KEY, tx TEXT);
CREATE TABLE IF NOT EXISTS leagues (season INTEGER, division INTEGER, number INTEGER, scored INTEGER NOT NULL DEFAULT 0, finished INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (season, division, number));
CREATE TABLE IF NOT EXISTS entries (season INTEGER, division INTEGER, number INTEGER, player TEXT, points INTEGER, ret REAL, weeks INTEGER, transfers INTEGER, joined INTEGER, house INTEGER, place INTEGER, starts INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (season, division, number, player));
CREATE INDEX IF NOT EXISTS entries_player ON entries (player, season);
CREATE TABLE IF NOT EXISTS gameweeks (gameweek INTEGER PRIMARY KEY, season INTEGER, week INTEGER, deadline INTEGER);
CREATE TABLE IF NOT EXISTS snapshots (gameweek INTEGER PRIMARY KEY, prices TEXT NOT NULL, ok INTEGER NOT NULL, one_source INTEGER NOT NULL, tx TEXT);
CREATE TABLE IF NOT EXISTS squads (player TEXT, gameweek INTEGER, state TEXT NOT NULL, squad TEXT, transfers INTEGER, extra INTEGER, rule INTEGER, tx TEXT, PRIMARY KEY (player, gameweek));
CREATE TABLE IF NOT EXISTS scores (player TEXT, gameweek INTEGER, points INTEGER, tx TEXT, PRIMARY KEY (player, gameweek));
CREATE TABLE IF NOT EXISTS offers (player TEXT, season INTEGER, until INTEGER, answer INTEGER, tx TEXT, PRIMARY KEY (player, season));
CREATE TABLE IF NOT EXISTS moves (player TEXT, season INTEGER, division INTEGER, up INTEGER, tx TEXT, PRIMARY KEY (player, season));
CREATE TABLE IF NOT EXISTS vaults (vault TEXT PRIMARY KEY, owner TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pots (vault TEXT, pot INTEGER, owner TEXT, manager TEXT, open INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (vault, pot));
CREATE INDEX IF NOT EXISTS pots_manager ON pots (manager);
CREATE TABLE IF NOT EXISTS trades (id TEXT PRIMARY KEY, vault TEXT, pot INTEGER, before TEXT, after TEXT, at INTEGER, tx TEXT);
CREATE INDEX IF NOT EXISTS trades_vault ON trades (vault);
CREATE TABLE IF NOT EXISTS fees (id TEXT PRIMARY KEY, vault TEXT, pot INTEGER, manager TEXT, amount TEXT, at INTEGER, tx TEXT);
CREATE TABLE IF NOT EXISTS passes (id TEXT PRIMARY KEY, player TEXT, kind TEXT, season INTEGER, payload TEXT, signature TEXT, tx TEXT);
CREATE TABLE IF NOT EXISTS mini_leagues (code TEXT PRIMARY KEY, name TEXT, owner TEXT);
CREATE TABLE IF NOT EXISTS push_subscriptions (endpoint TEXT PRIMARY KEY, player TEXT, keys TEXT, off TEXT NOT NULL DEFAULT '', sent TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS arrivals (id TEXT PRIMARY KEY, vault TEXT, chain TEXT, tx TEXT, state TEXT, at INTEGER, result TEXT);
CREATE TABLE IF NOT EXISTS ticks (at INTEGER PRIMARY KEY, prices TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cursors (name TEXT PRIMARY KEY, value TEXT);

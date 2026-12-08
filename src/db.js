const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");
const { databasePath } = require("./config");
fs.mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
const db = new Database(databasePath);
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS warnings (id INTEGER PRIMARY KEY AUTOINCREMENT,guild_id TEXT NOT NULL,user_id TEXT NOT NULL,moderator_id TEXT NOT NULL,reason TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY AUTOINCREMENT,guild_id TEXT NOT NULL,channel_id TEXT NOT NULL UNIQUE,opener_id TEXT NOT NULL,type TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,closed_at TEXT,reason TEXT NOT NULL DEFAULT 'Não informado',assigned_staff_id TEXT);
CREATE TABLE IF NOT EXISTS ticket_feedback (id INTEGER PRIMARY KEY AUTOINCREMENT,ticket_id INTEGER NOT NULL UNIQUE,guild_id TEXT NOT NULL,channel_id TEXT NOT NULL,opener_id TEXT NOT NULL,staff_id TEXT,rating INTEGER NOT NULL,comment TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS setup_resources (id INTEGER PRIMARY KEY AUTOINCREMENT,guild_id TEXT NOT NULL,resource_type TEXT NOT NULL,resource_id TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS settings (guild_id TEXT NOT NULL,key TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY (guild_id,key));
`);
const columns = db.prepare("PRAGMA table_info(tickets)").all().map(c => c.name);
if (!columns.includes("reason")) db.exec("ALTER TABLE tickets ADD COLUMN reason TEXT NOT NULL DEFAULT 'Não informado'");
if (!columns.includes("assigned_staff_id")) db.exec("ALTER TABLE tickets ADD COLUMN assigned_staff_id TEXT");
module.exports = db;

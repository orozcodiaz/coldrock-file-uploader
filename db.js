const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const fs = require("fs");

const dbDir = path.join(__dirname, "db");
const dbPath = path.join(dbDir, "uploader.db");

if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error("DB open error:", err.message);
        process.exit(1);
    }
});

db.run(
    `CREATE TABLE IF NOT EXISTS uploads (
        id TEXT PRIMARY KEY,
        storage_filename TEXT NOT NULL,
        original_name TEXT NOT NULL,
        ip_address TEXT,
        user_agent TEXT,
        created_at INTEGER DEFAULT (strftime('%s', 'now'))
    )`,
    (err) => {
        if (err) {
            console.error("DB init error:", err.message);
            process.exit(1);
        }
        // Add new columns to existing DBs (no-op if already present)
        db.run("ALTER TABLE uploads ADD COLUMN ip_address TEXT", () => {});
        db.run("ALTER TABLE uploads ADD COLUMN user_agent TEXT", () => {});
    }
);

function getById(id, cb) {
    db.get("SELECT id, storage_filename, original_name, ip_address, user_agent FROM uploads WHERE id = ?", [id], cb);
}

function insert(id, storageFilename, originalName, ipAddress, userAgent, cb) {
    db.run(
        "INSERT INTO uploads (id, storage_filename, original_name, ip_address, user_agent) VALUES (?, ?, ?, ?, ?)",
        [id, storageFilename, originalName, ipAddress || null, userAgent || null],
        cb
    );
}

module.exports = { db, getById, insert };

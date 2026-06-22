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

db.serialize(() => {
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
        }
    );
    // Add new columns to existing DBs (no-op if already present)
    db.run("ALTER TABLE uploads ADD COLUMN ip_address TEXT", () => {});
    db.run("ALTER TABLE uploads ADD COLUMN user_agent TEXT", () => {});
});

function getById(id, cb) {
    db.get("SELECT id, storage_filename, original_name, ip_address, user_agent, created_at FROM uploads WHERE id = ?", [id], cb);
}

function insert(id, storageFilename, originalName, ipAddress, userAgent, cb) {
    db.run(
        "INSERT INTO uploads (id, storage_filename, original_name, ip_address, user_agent) VALUES (?, ?, ?, ?, ?)",
        [id, storageFilename, originalName, ipAddress || null, userAgent || null],
        cb
    );
}

function list({ limit = 50, offset = 0, search = "", order = "desc" } = {}, cb) {
    const direction = String(order).toLowerCase() === "asc" ? "ASC" : "DESC";
    const params = [];
    let where = "";
    if (search) {
        where = "WHERE original_name LIKE ? OR id LIKE ? OR storage_filename LIKE ?";
        const like = `%${search}%`;
        params.push(like, like, like);
    }
    const safeLimit = Math.max(1, Math.min(1000, Number(limit) || 50));
    const safeOffset = Math.max(0, Number(offset) || 0);
    params.push(safeLimit, safeOffset);
    db.all(
        `SELECT id, storage_filename, original_name, ip_address, user_agent, created_at
         FROM uploads
         ${where}
         ORDER BY created_at ${direction}
         LIMIT ? OFFSET ?`,
        params,
        cb
    );
}

function count({ search = "" } = {}, cb) {
    const params = [];
    let where = "";
    if (search) {
        where = "WHERE original_name LIKE ? OR id LIKE ? OR storage_filename LIKE ?";
        const like = `%${search}%`;
        params.push(like, like, like);
    }
    db.get(`SELECT COUNT(*) AS total FROM uploads ${where}`, params, cb);
}

module.exports = { db, getById, insert, list, count };

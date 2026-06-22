#!/usr/bin/env node

const path = require("path");
const fs = require("fs");
const { db, list, count, getById } = require("./db");

const uploadDir = path.join(__dirname, "uploads");

function parseArgs(argv) {
    const args = { _: [], flags: {} };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a.startsWith("--")) {
            const key = a.slice(2);
            const next = argv[i + 1];
            if (next === undefined || next.startsWith("--")) {
                args.flags[key] = true;
            } else {
                args.flags[key] = next;
                i++;
            }
        } else {
            args._.push(a);
        }
    }
    return args;
}

function formatBytes(n) {
    if (n === null || n === undefined || Number.isNaN(n)) return "-";
    if (n < 1024) return `${n} B`;
    const units = ["KB", "MB", "GB", "TB"];
    let v = n / 1024;
    let u = 0;
    while (v >= 1024 && u < units.length - 1) { v /= 1024; u++; }
    return `${v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${units[u]}`;
}

function formatDate(epochSeconds) {
    if (!epochSeconds) return "-";
    const d = new Date(Number(epochSeconds) * 1000);
    if (Number.isNaN(d.getTime())) return "-";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function truncate(s, n) {
    s = String(s ?? "");
    if (s.length <= n) return s;
    return s.slice(0, Math.max(1, n - 1)) + "…";
}

function statSize(storageFilename) {
    try {
        const st = fs.statSync(path.join(uploadDir, storageFilename));
        return st.size;
    } catch {
        return null;
    }
}

function printTable(rows) {
    const headers = ["ID", "ORIGINAL NAME", "SIZE", "UPLOADED", "IP", "ON DISK"];
    const data = rows.map((r) => {
        const size = statSize(r.storage_filename);
        const onDisk = size === null ? "missing" : "ok";
        return [
            r.id,
            truncate(r.original_name, 40),
            formatBytes(size),
            formatDate(r.created_at),
            truncate(r.ip_address || "-", 22),
            onDisk
        ];
    });
    const widths = headers.map((h, i) =>
        Math.max(h.length, ...data.map((row) => String(row[i]).length))
    );
    const fmt = (cols) => cols.map((c, i) => String(c).padEnd(widths[i])).join("  ");
    const sep = widths.map((w) => "-".repeat(w)).join("  ");
    console.log(fmt(headers));
    console.log(sep);
    for (const row of data) console.log(fmt(row));
}

function printHelp() {
    console.log(`Usage: node cli.js <command> [options]

Commands:
  list                       Show uploaded files (default)
  show <id>                  Show full details for a single upload
  help                       Show this message

Options for "list":
  --limit <n>                Max rows to show (default 50, max 1000)
  --offset <n>               Rows to skip (default 0)
  --search <text>            Match against id, original name, or stored filename
  --order <asc|desc>         Sort by upload time (default desc)
  --json                     Output JSON instead of a table

Examples:
  node cli.js list
  node cli.js list --limit 10 --search report
  node cli.js list --json > uploads.json
  node cli.js show jUdsSp
`);
}

function close(code = 0) {
    db.close(() => process.exit(code));
}

function cmdList(flags) {
    const opts = {
        limit: flags.limit ? Number(flags.limit) : 50,
        offset: flags.offset ? Number(flags.offset) : 0,
        search: typeof flags.search === "string" ? flags.search : "",
        order: typeof flags.order === "string" ? flags.order : "desc"
    };
    count({ search: opts.search }, (cErr, cRow) => {
        if (cErr) {
            console.error("Failed to count uploads:", cErr.message);
            return close(1);
        }
        list(opts, (err, rows) => {
            if (err) {
                console.error("Failed to list uploads:", err.message);
                return close(1);
            }
            if (flags.json) {
                const out = rows.map((r) => {
                    const size = statSize(r.storage_filename);
                    return {
                        id: r.id,
                        original_name: r.original_name,
                        storage_filename: r.storage_filename,
                        size_bytes: size,
                        on_disk: size !== null,
                        ip_address: r.ip_address,
                        user_agent: r.user_agent,
                        created_at: r.created_at ? Number(r.created_at) : null
                    };
                });
                console.log(JSON.stringify({ total: cRow.total, count: out.length, items: out }, null, 2));
                return close(0);
            }
            if (!rows.length) {
                console.log("No uploads found.");
                return close(0);
            }
            printTable(rows);
            const shown = rows.length;
            const total = cRow.total;
            const tail = opts.search ? ` (filter: "${opts.search}")` : "";
            console.log("");
            console.log(`Showing ${shown} of ${total}${tail}.`);
            return close(0);
        });
    });
}

function cmdShow(id, flags) {
    if (!id) {
        console.error("Missing <id>. Usage: node cli.js show <id>");
        return close(2);
    }
    getById(id, (err, row) => {
        if (err) {
            console.error("Failed to fetch upload:", err.message);
            return close(1);
        }
        if (!row) {
            console.error(`No upload with id "${id}".`);
            return close(1);
        }
        const size = statSize(row.storage_filename);
        const payload = {
            id: row.id,
            original_name: row.original_name,
            storage_filename: row.storage_filename,
            storage_path: path.join(uploadDir, row.storage_filename),
            size_bytes: size,
            size_human: size === null ? null : formatBytes(size),
            on_disk: size !== null,
            ip_address: row.ip_address,
            user_agent: row.user_agent,
            created_at: row.created_at ? Number(row.created_at) : null,
            created_at_human: formatDate(row.created_at)
        };
        if (flags.json) {
            console.log(JSON.stringify(payload, null, 2));
            return close(0);
        }
        for (const [k, v] of Object.entries(payload)) {
            console.log(`${k.padEnd(18)}  ${v ?? "-"}`);
        }
        return close(0);
    });
}

const { _: positional, flags } = parseArgs(process.argv.slice(2));
const command = positional[0] || "list";

switch (command) {
    case "list":
    case "ls":
        cmdList(flags);
        break;
    case "show":
    case "get":
        cmdShow(positional[1], flags);
        break;
    case "help":
    case "--help":
    case "-h":
        printHelp();
        close(0);
        break;
    default:
        console.error(`Unknown command: ${command}`);
        printHelp();
        close(2);
}

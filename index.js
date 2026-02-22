const express = require("express");
const bodyParser = require("body-parser");
const csrf = require("csurf");
const cookieParser = require("cookie-parser");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const https = require("https");
const { nanoid, customAlphabet } = require("nanoid");

// 6-character mixed-case link id (e.g. jUdsSp)
const shortId = customAlphabet("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", 6);
const { getById, insert } = require("./db");

require("dotenv").config();

const RECAPTCHA_SECRET = process.env.RECAPTCHA_SECRET_KEY;
const RECAPTCHA_SITE_KEY = process.env.RECAPTCHA_SITE_KEY;

function verifyRecaptcha(token) {
    return new Promise((resolve) => {
        if (!RECAPTCHA_SECRET || !token) {
            return resolve(false);
        }
        const data = new URLSearchParams({ secret: RECAPTCHA_SECRET, response: token }).toString();
        const req = https.request(
            {
                hostname: "www.google.com",
                path: "/recaptcha/api/siteverify",
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(data) }
            },
            (res) => {
                let body = "";
                res.on("data", (chunk) => { body += chunk; });
                res.on("end", () => {
                    try {
                        const json = JSON.parse(body);
                        resolve(Boolean(json.success));
                    } catch {
                        resolve(false);
                    }
                });
            }
        );
        req.on("error", () => resolve(false));
        req.write(data);
        req.end();
    });
}

const app = express();
const port = process.env.APP_PORT || 5000;

// CSRF: read token from header (for multipart uploads) or body
app.use(cookieParser());
app.use(csrf({
    cookie: true,
    value: (req) => req.get("X-CSRF-Token") || (req.body && req.body._csrf)
}));

app.set("view engine", "ejs");
app.set("trust proxy", true);
app.use(express.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Pass CSRF token to views
app.use((req, res, next) => {
    res.locals.csrfToken = req.csrfToken();
    next();
});

// Uploads directory (multer will create if missing with dest)
const uploadDir = path.join(__dirname, "uploads");
const upload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => {
            if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
            cb(null, uploadDir);
        },
        filename: (req, file, cb) => {
            const ext = path.extname(file.originalname) || "";
            cb(null, nanoid() + ext);
        }
    }),
    limits: { fileSize: 500 * 1024 * 1024 } // 500MB
});

// Home Page (Paste Form)
app.get("/", (req, res) => {
    return res.render("index", {
        baseUrl: `${req.protocol}://${req.get("host")}/`,
        currentYear: new Date().getFullYear(),
        recaptchaSiteKey: RECAPTCHA_SITE_KEY || ""
    });
});

// File upload (POST /upload for client; POST /u also supported)
const uploadHandler = async (req, res) => {
    const token = req.body && (req.body.recaptchaToken || req.body["g-recaptcha-response"]);
    if (!RECAPTCHA_SECRET) {
        res.setHeader("Content-Type", "application/json");
        return res.status(503).json({ success: false, error: "reCAPTCHA not configured" });
    }
    const valid = await verifyRecaptcha(token);
    if (!valid) {
        res.setHeader("Content-Type", "application/json");
        return res.status(400).json({ success: false, error: "reCAPTCHA verification failed" });
    }
    if (!req.file) {
        res.setHeader("Content-Type", "application/json");
        return res.status(400).json({ success: false, error: "No file uploaded" });
    }
    const id = shortId();
    insert(id, req.file.filename, req.file.originalname, req.ip || req.socket?.remoteAddress, req.get("user-agent") || "", (err) => {
        res.setHeader("Content-Type", "application/json");
        if (err) {
            console.error("DB insert error:", err);
            return res.status(500).json({ success: false, error: "Upload failed" });
        }
        return res.json({ success: true, id });
    });
};
const uploadErrorHandler = (err, req, res, next) => {
    res.setHeader("Content-Type", "application/json");
    if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({ success: false, error: "File too large (max 500MB)" });
        }
        return res.status(400).json({ success: false, error: err.message });
    }
    if (err) return res.status(500).json({ success: false, error: "Upload failed" });
    next(err);
};
app.post("/upload", upload.single("fileUpload"), uploadHandler, uploadErrorHandler);
app.post("/u", upload.single("fileUpload"), uploadHandler, uploadErrorHandler);

// Id must be safe (nanoid alphabet)
function isValidId(id) {
    return typeof id === "string" && id.length > 0 && /^[a-zA-Z0-9_-]+$/.test(id);
}

// File page: mysite.com/a/jUdsSp (link is /a/ + id, not /file/)
app.get("/a/:id", (req, res) => {
    const id = req.params.id;
    if (!isValidId(id)) return res.status(404).render("errors/404");
    getById(id, (err, row) => {
        if (err || !row) return res.status(404).render("errors/404");
        const baseUrl = `${req.protocol}://${req.get("host")}/`;
        const linkUrl = baseUrl + "a/" + id;
        const downloadUrl = baseUrl + "d/" + id;
        return res.render("file", {
            id,
            linkUrl,
            downloadUrl,
            originalName: row.original_name,
            currentYear: new Date().getFullYear(),
            recaptchaSiteKey: RECAPTCHA_SITE_KEY || ""
        });
    });
});

// Legacy: redirect /file/:id to /a/:id
app.get("/file/:id", (req, res) => {
    if (!isValidId(req.params.id)) return res.status(404).render("errors/404");
    return res.redirect(301, "/a/" + req.params.id);
});

// Legacy: redirect /u/:id to /a/:id
app.get("/u/:id", (req, res) => {
    if (!isValidId(req.params.id)) return res.status(404).render("errors/404");
    return res.redirect(301, "/a/" + req.params.id);
});

// Download by short id; response uses original filename
app.get("/d/:id", (req, res) => {
    if (!isValidId(req.params.id)) return res.status(404).render("errors/404");
    getById(req.params.id, (err, row) => {
        if (err || !row) return res.status(404).render("errors/404");
        const filePath = path.join(uploadDir, row.storage_filename);
        if (!fs.existsSync(filePath)) return res.status(404).render("errors/404");
        const safe = row.original_name.replace(/[\r\n"]/g, "_").replace(/\\/g, "_");
        const encoded = encodeURIComponent(row.original_name);
        res.setHeader("Content-Disposition", "attachment; filename=\"" + safe + "\"; filename*=UTF-8''" + encoded);
        return res.sendFile(filePath);
    });
});

// Download with reCAPTCHA (POST from file page)
app.post("/d/:id", async (req, res) => {
    if (!isValidId(req.params.id)) return res.status(404).json({ error: "Not found" });
    const token = req.body && req.body.recaptchaToken;
    if (!RECAPTCHA_SECRET) return res.status(503).json({ error: "reCAPTCHA not configured" });
    const valid = await verifyRecaptcha(token);
    if (!valid) return res.status(400).json({ error: "reCAPTCHA verification failed" });
    getById(req.params.id, (err, row) => {
        if (err || !row) return res.status(404).json({ error: "Not found" });
        const filePath = path.join(uploadDir, row.storage_filename);
        if (!fs.existsSync(filePath)) return res.status(404).json({ error: "Not found" });
        const safe = row.original_name.replace(/[\r\n"]/g, "_").replace(/\\/g, "_");
        const encoded = encodeURIComponent(row.original_name);
        res.setHeader("Content-Disposition", "attachment; filename=\"" + safe + "\"; filename*=UTF-8''" + encoded);
        return res.sendFile(filePath);
    });
});

// Static files (after /a, /d, /file, /u so those paths are not served from public)
app.use(express.static("public"));

// 404 Handler (MUST be at the end)
app.use((req, res) => {
    return res.status(404).render("errors/404");
});

// 500 Error Handler
app.use((err, req, res, next) => {
    console.error("Server error:", err);
    return res.status(500).render("errors/500");
});

// Start Server
app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});
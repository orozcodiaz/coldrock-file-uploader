const express = require("express");
const bodyParser = require("body-parser");
const csrf = require("csurf");
const cookieParser = require("cookie-parser");
const multer = require("multer");
const path = require("path");
const { nanoid } = require("nanoid");

require("dotenv").config();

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
app.use(express.static("public"));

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
            const fs = require("fs");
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
        currentYear: new Date().getFullYear()
    });
});

// File upload
app.post("/upload", upload.single("fileUpload"), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, error: "No file uploaded" });
    }
    return res.json({
        success: true,
        file: { name: req.file.originalname, path: req.file.filename }
    });
}, (err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({ success: false, error: "File too large (max 500MB)" });
        }
        return res.status(400).json({ success: false, error: err.message });
    }
    if (err) return res.status(500).json({ success: false, error: "Upload failed" });
    next(err);
});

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
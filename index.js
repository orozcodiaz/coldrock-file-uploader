const express = require("express");
const bodyParser = require("body-parser");
const csrf = require("csurf");
const cookieParser = require("cookie-parser");

require("dotenv").config();

const app = express();
const port = process.env.APP_PORT || 5000;

app.set("view engine", "ejs");
app.set("trust proxy", true);
app.use(express.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static("public"));
app.use(cookieParser()); // Required for csurf
app.use(csrf({ cookie: true })); // Enable CSRF protection with cookies

// Pass CSRF token to views
app.use((req, res, next) => {
    res.locals.csrfToken = req.csrfToken();
    next();
});

// Home Page (Paste Form)
app.get("/", (req, res) => {
    return res.render("index", {
        baseUrl: `${req.protocol}://${req.get("host")}/`,
        currentYear: new Date().getFullYear()
    });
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
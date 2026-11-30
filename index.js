
import "dotenv/config";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import hbs from "hbs";
import router from "./routes/index.js";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname } from "node:path";
import session from "express-session";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();

const PORT = Number(process.env.PORT || 3003);
const HOST = process.env.HOST || "0.0.0.0";

// Express session configuration
if (!process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET is missing from your .env file.");
}

app.use(session({
    name: "apexstay_m3.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 8 * 60 * 60 * 1000
    }
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

// XianFire view engine: .xian files are Handlebars templates with shared partials.
app.engine("xian", (filePath, options, callback) => {
    const originalPartialsDir = hbs.partialsDir;
    hbs.partialsDir = path.join(__dirname, "views");

    hbs.__express(filePath, options, (err, html) => {
        hbs.partialsDir = originalPartialsDir;
        callback(err, html);
    });
});

app.set("views", path.join(__dirname, "views"));
app.set("view engine", "xian");

hbs.registerHelper("eq", (a, b) => String(a) === String(b));

const partialsDir = path.join(__dirname, "views/partials");

fs.mkdirSync(partialsDir, { recursive: true });

for (const file of fs.readdirSync(partialsDir).filter((name) => name.endsWith(".xian"))) {
    hbs.registerPartial(
        file.replace(/\.xian$/, ""),
        fs.readFileSync(path.join(partialsDir, file), "utf8")
    );
}

// Health check
app.get("/health", (_req, res) => {
    res.json({
        status: "ok",
        service: "Module 3 Timekeeping & Payroll"
    });
});

// Application routes
app.use("/", router);

// Unknown API route -> JSON 404 instead of an HTML page
app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Route not found" });
});

// Global error handler
app.use((err, req, res, _next) => {
    console.error(err);

    if (res.headersSent) return;

    let status = err.status || 500;
    let message = err.message || "Something went wrong.";

    if (err.name === "SequelizeValidationError") {
        status = 400;
        message = err.errors.map((e) => e.message).join(", ");
    } else if (err.name === "SequelizeUniqueConstraintError") {
        status = 409;
        message = "A record with the same unique values already exists.";
    } else if (err.type === "entity.parse.failed") {
        status = 400;
        message = "Invalid JSON body.";
    } else if (status === 500 && /^Sequelize/.test(err.name || "")) {
        message = "Database error. Check that MySQL is running and run: npm run migrate";
    }

    res.status(status).json({ error: message });
});

export default app;

// Start server
export const startServer = (port = PORT) => new Promise((resolve, reject) => {
    const server = app.listen(port, HOST, () => {
        console.log(`🔥 ApexStay Module 3 (XianFire) running at http://localhost:${port}`);
        resolve(server);
    });

    server.on("error", reject);
});

const isDirectRun = process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun && !process.env.XIAN_ELECTRON) {
    startServer();
}

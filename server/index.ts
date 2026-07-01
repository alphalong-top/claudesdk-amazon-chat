import express from "express";
import multer from "multer";
import { getAgentRuntimeHealth } from "./agents/provider.js";
import { fileLog } from "./logger.js";
import { runMigrations } from "./db/migrate.js";
import { settingsRouter } from "./routes/settings.js";
import { conversationsRouter } from "./routes/conversations.js";
import { chatRouter } from "./agent-ui/chat-route.js";
import { artifactsRouter } from "./routes/artifacts.js";
import { runsRouter } from "./routes/runs.js";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

runMigrations();

const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");
const REPORTS_DIR = path.resolve(process.cwd(), "reports");
const REVIEW_REPORTS_DIR = path.resolve(process.cwd(), "review-analysis-reports");
const CATEGORY_REPORTS_DIR = path.resolve(process.cwd(), "category-reports");
const KEYWORD_REPORTS_DIR = path.resolve(process.cwd(), "keyword-reports");
const PRODUCT_RESEARCH_REPORTS_DIR = path.resolve(process.cwd(), "product-research-reports");
const HIDDEN_REPORT_DIRS = new Set(["archive"]);

[UPLOAD_DIR, REPORTS_DIR, REVIEW_REPORTS_DIR, CATEGORY_REPORTS_DIR, KEYWORD_REPORTS_DIR, PRODUCT_RESEARCH_REPORTS_DIR].forEach((d) => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

const upload = multer({
  dest: UPLOAD_DIR,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [".csv", ".xlsx", ".xls", ".txt", ".md"];
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, allowed.includes(ext));
  },
});

function scanDir(dir: string, base: string, urlPrefix = ""): any[] {
  const items: any[] = [];
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && HIDDEN_REPORT_DIRS.has(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      const relPath = path.posix.join(urlPrefix, path.relative(base, fullPath).replace(/\\/g, "/"));
      if (entry.isDirectory()) {
        const children = scanDir(fullPath, base, urlPrefix);
        if (children.length > 0) {
          items.push({ name: entry.name, path: relPath, type: "directory", children });
        }
      } else {
        items.push({ name: entry.name, path: relPath, type: "file" });
      }
    }
  } catch { /* ignore */ }
  return items;
}

function scanReports(): any[] {
  const tree: any[] = [];

  const reports = scanDir(REPORTS_DIR, REPORTS_DIR, "reports");
  if (reports.length > 0) {
    tree.push({ name: "reports", path: "reports", type: "directory", children: reports });
  }

  const reviewReports = scanDir(REVIEW_REPORTS_DIR, REVIEW_REPORTS_DIR, "review-analysis-reports");
  if (reviewReports.length > 0) {
    tree.push({ name: "review-analysis-reports", path: "review-analysis-reports", type: "directory", children: reviewReports });
  }

  const categoryReports = scanDir(CATEGORY_REPORTS_DIR, CATEGORY_REPORTS_DIR, "category-reports");
  if (categoryReports.length > 0) {
    tree.push({ name: "category-reports", path: "category-reports", type: "directory", children: categoryReports });
  }

  const keywordReports = scanDir(KEYWORD_REPORTS_DIR, KEYWORD_REPORTS_DIR, "keyword-reports");
  if (keywordReports.length > 0) {
    tree.push({ name: "keyword-reports", path: "keyword-reports", type: "directory", children: keywordReports });
  }

  const productResearchReports = scanDir(PRODUCT_RESEARCH_REPORTS_DIR, PRODUCT_RESEARCH_REPORTS_DIR, "product-research-reports");
  if (productResearchReports.length > 0) {
    tree.push({ name: "product-research-reports", path: "product-research-reports", type: "directory", children: productResearchReports });
  }

  return tree;
}

// --- Express ---
const app = express();
app.use(express.json());
const distPath = path.join(__dirname, "..");
app.use(express.static(distPath));
app.use("/reports", express.static(REPORTS_DIR));
app.use("/review-analysis-reports", express.static(REVIEW_REPORTS_DIR));
app.use("/category-reports", express.static(CATEGORY_REPORTS_DIR));
app.use("/keyword-reports", express.static(KEYWORD_REPORTS_DIR));
app.use("/product-research-reports", express.static(PRODUCT_RESEARCH_REPORTS_DIR));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", env: getAgentRuntimeHealth() });
});

app.use("/api/settings", settingsRouter);
app.use("/api/conversations", conversationsRouter);
app.use("/api/chat", chatRouter);
app.use("/api/artifacts", artifactsRouter);
app.use("/api/runs", runsRouter);

app.get("/api/files", (_req, res) => {
  const files = fs.readdirSync(UPLOAD_DIR).map((name) => {
    const stat = fs.statSync(path.join(UPLOAD_DIR, name));
    return { name, path: `uploads/${name}`, size: stat.size, modified: stat.mtime };
  });
  res.json(files);
});

app.get("/api/reports", (_req, res) => {
  const tree = scanReports();
  res.json(tree);
});

app.post("/api/upload", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  const result = {
    name: req.file.originalname,
    path: `uploads/${req.file.filename}`,
    size: req.file.size,
  };
  fileLog("Upload", result.name, result.path);
  res.json(result);
});

app.get("*", (_req, res) => res.sendFile(path.join(distPath, "index.html")));

const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3005;
app.listen(PORT, () => {
  fileLog("Server", `AmazonChat Server listening on :${PORT}`);
});

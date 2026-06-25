import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import multer from "multer";
import { AgentSession } from "./agent-client.js";
import { getAgentRuntimeHealth } from "./agents/provider.js";
import type { AgentMessage } from "./agents/types.js";
import { fileLog } from "./logger.js";
import { runMigrations } from "./db/migrate.js";
import { settingsRouter } from "./routes/settings.js";
import { conversationsRouter } from "./routes/conversations.js";
import { chatRouter } from "./agent-ui/chat-route.js";
import { artifactsRouter } from "./routes/artifacts.js";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

runMigrations();

interface ClientWS extends WebSocket {
  isAlive: boolean;
  chatId?: string;
}

interface Session {
  id: string;
  agent: AgentSession;
  subscribers: Set<ClientWS>;
  listening: boolean;
}

interface OutMessage {
  type: string;
  content?: string;
  toolName?: string;
  toolInput?: unknown;
  success?: boolean;
  cost?: number;
  duration?: number;
  error?: string;
  files?: Array<{ name: string; path: string; size: number }>;
}

const sessions = new Map<string, Session>();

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

function getOrCreateSession(chatId: string): Session {
  let session = sessions.get(chatId);
  if (!session) {
    fileLog("Server", "New session:", chatId);
    session = { id: chatId, agent: new AgentSession(), subscribers: new Set(), listening: false };
    sessions.set(chatId, session);
  }
  return session;
}

function broadcast(session: Session, data: OutMessage) {
  const msg = JSON.stringify(data);
  fileLog("WS.out", data.type, data.toolName || data.content?.substring(0, 60) || "");
  for (const client of session.subscribers) {
    if (client.readyState === WebSocket.OPEN) client.send(msg);
  }
}

function formatMessage(message: AgentMessage): OutMessage | null {
  if (message.type === "assistant" && message.content) {
    return { type: "assistant_message", content: message.content };
  }
  if (message.type === "tool_use") {
    return { type: "tool_use", toolName: message.toolName, toolInput: message.toolInput };
  }
  if (message.type === "result") {
    return { type: "result", success: message.success, cost: message.cost, duration: message.duration };
  }
  if (message.type === "error") {
    return { type: "error", error: message.error || "unknown agent error" };
  }
  return null;
}

async function startListening(session: Session) {
  if (session.listening) return;
  session.listening = true;

  try {
    for await (const message of session.agent.getOutputStream()) {
      const out = formatMessage(message);
      if (out) broadcast(session, out);
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    fileLog("Server", "listen error:", msg);
    broadcast(session, { type: "error", error: msg });
  } finally {
    session.listening = false;
  }
}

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

app.get("/api/sessions", (_req, res) => res.json([...sessions.keys()]));
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", sessions: sessions.size, env: getAgentRuntimeHealth() });
});

app.use("/api/settings", settingsRouter);
app.use("/api/conversations", conversationsRouter);
app.use("/api/chat", chatRouter);
app.use("/api/artifacts", artifactsRouter);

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

// --- WebSocket ---
const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

wss.on("connection", (ws: ClientWS) => {
  fileLog("WS", "Client connected");
  ws.isAlive = true;
  ws.on("pong", () => { ws.isAlive = true; });

  ws.on("message", (data) => {
    let msg: any;
    try { msg = JSON.parse(data.toString()); } catch { return; }

    fileLog("WS.in", msg.type, (msg.content || msg.chatId || "").substring(0, 60));

    if (msg.type === "subscribe") {
      const chatId = msg.chatId || "default";
      const session = getOrCreateSession(chatId);
      session.subscribers.add(ws);
      ws.chatId = chatId;
      ws.send(JSON.stringify({ type: "subscribed", chatId }));
    }

    if (msg.type === "chat") {
      const chatId = msg.chatId || "default";
      const session = getOrCreateSession(chatId);
      session.subscribers.add(ws);
      ws.chatId = chatId;
      broadcast(session, { type: "user_message", content: msg.content });
      session.agent.sendMessage(msg.content);
      startListening(session);
    }
  });

  ws.on("close", () => {
    for (const session of sessions.values()) session.subscribers.delete(ws);
  });
});


// Cleanup empty sessions every 5 minutes
setInterval(() => {
  for (const [id, session] of sessions) {
    if (session.subscribers.size === 0 && !session.listening) {
      session.agent.close();
      sessions.delete(id);
    }
  }
}, 5 * 60 * 1000);
setInterval(() => {
  wss.clients.forEach((ws) => {
    const c = ws as ClientWS;
    if (!c.isAlive) return c.terminate();
    c.isAlive = false;
    c.ping();
  });
}, 30000);

const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3005;
server.listen(PORT, () => {
  fileLog("Server", `AmazonChat Server listening on :${PORT}`);
});

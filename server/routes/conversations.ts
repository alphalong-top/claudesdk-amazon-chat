import express from "express";
import {
  archiveConversation,
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  renameConversation,
} from "../db/repositories/conversations.js";
import { deleteArtifactsForConversation } from "../db/repositories/artifacts.js";
import { getLatestRunForConversation, listToolEvents } from "../db/repositories/runs.js";

export const conversationsRouter = express.Router();

conversationsRouter.get("/", (req, res) => {
  res.json(listConversations({ includeArchived: req.query.includeArchived === "true" }));
});

conversationsRouter.post("/", (req, res) => {
  res.status(201).json(createConversation({ title: req.body?.title }));
});

conversationsRouter.get("/:id", (req, res) => {
  const conversation = getConversation(req.params.id);
  if (!conversation) return res.status(404).json({ error: "Conversation not found" });
  const latestRun = getLatestRunForConversation(req.params.id);
  res.json({
    ...conversation,
    latestRun,
    toolEvents: latestRun ? listToolEvents(latestRun.id) : [],
  });
});

conversationsRouter.patch("/:id", (req, res) => {
  res.json(renameConversation(req.params.id, String(req.body?.title || "未命名会话")));
});

conversationsRouter.post("/:id/archive", (req, res) => {
  archiveConversation(req.params.id);
  res.json({ ok: true });
});

conversationsRouter.delete("/:id", (req, res) => {
  if (req.query.deleteArtifacts === "true") deleteArtifactsForConversation(req.params.id);
  deleteConversation(req.params.id);
  res.json({ ok: true, deleteArtifacts: req.query.deleteArtifacts === "true" });
});

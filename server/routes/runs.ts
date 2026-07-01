import express from "express";
import { cancelRun, getRun } from "../db/repositories/runs.js";
import { cancelActiveRun } from "../agent-ui/active-runs.js";

export const runsRouter = express.Router();

runsRouter.post("/:id/cancel", (req, res) => {
  const run = getRun(req.params.id);
  if (!run) {
    res.status(404).json({ error: "Run not found" });
    return;
  }

  const reason = typeof req.body?.reason === "string" && req.body.reason.trim()
    ? req.body.reason.trim()
    : "用户已停止本次运行。";
  const signalled = cancelActiveRun(req.params.id, reason);
  const cancelled = cancelRun(req.params.id, reason);
  res.json({ run: cancelled, signalled });
});

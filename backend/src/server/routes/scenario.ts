import { Router } from "express";
import * as simulationSandbox from "../engine/simulationSandbox";

const router = Router();

router.post("/", async (req, res, next) => {
  try {
    const { segment_id, status } = req.body;
    if (!segment_id || !["OPEN", "CONGESTED", "BLOCKED"].includes(status)) {
      return res.status(400).json({ error: "segment_id and a valid status are required" });
    }
    const result = simulationSandbox.createScenario(segment_id, status);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;

import { Router } from "express";
import * as simulationSandbox from "../engine/simulationSandbox";
import { scenarioSchema, validate } from "../middleware/validate";

const router = Router();

router.post("/", validate(scenarioSchema), async (req, res, next) => {
  try {
    const { segment_id, status } = req.body;
    const result = simulationSandbox.createScenario(segment_id, status);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;

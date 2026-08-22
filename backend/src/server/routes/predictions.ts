import { Router } from "express";
import { simulator } from "../engine/simulator";
import { findProjectedConflicts } from "../engine/forecastEngine";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const trains = Array.from(simulator.getTrains().values());
    const conflicts = findProjectedConflicts(trains);

    res.json({ conflicts });
  } catch (err) {
    next(err);
  }
});

export default router;

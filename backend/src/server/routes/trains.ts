import { Router } from "express";
import * as trainService from "../services/trainService";
import { simulator } from "../engine/simulator";
import {
  createTrainSchema,
  rerouteDecisionSchema,
  trainSpeedSchema,
  trainStatusSchema,
  validate,
} from "../middleware/validate";

const router = Router();

router.post("/", validate(createTrainSchema), async (req, res, next) => {
  try {
    const train = await trainService.createTrain(req.body);
    res.status(201).json(train);
  } catch (err) {
    next(err);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const requestedLimit = Number.parseInt(String(req.query.limit ?? "50"), 10);
    const requestedOffset = Number.parseInt(String(req.query.offset ?? "0"), 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 100)
      : 50;
    const offset = Number.isFinite(requestedOffset)
      ? Math.max(requestedOffset, 0)
      : 0;
    const { trains, total } = await trainService.getAllTrains(limit, offset);
    const running = trains.filter((t: any) => t.status === "RUNNING" || t.status === "REROUTING").length;
    const delayed = trains.filter((t: any) => (t.delay_minutes || 0) > 2).length;
    res.json({
      trains,
      meta: { total, limit, offset, running, delayed, rerouting: trains.filter((t: any) => t.status === "REROUTING").length },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const train = await trainService.getTrainById(req.params.id);
    if (!train) return res.status(404).json({ success: false, error: "We couldn't find that train. Check the ID and try again.", code: "TRAIN_NOT_FOUND" });
    res.json(train);
  } catch (err) {
    next(err);
  }
});

router.get("/:id/live", async (req, res, next) => {
  try {
    const live = await trainService.getTrainLive(req.params.id);
    if (!live) return res.status(404).json({ success: false, error: "We couldn't find that train. Check the ID and try again.", code: "TRAIN_NOT_FOUND" });
    res.json(live);
  } catch (err) {
    next(err);
  }
});

router.get("/:id/events", async (req, res, next) => {
  try {
    const events = await trainService.getTrainEvents(req.params.id);
    res.json({ train_id: req.params.id, events });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/route", async (req, res, next) => {
  try {
    const route = await trainService.getTrainRoute(req.params.id);
    if (!route) return res.status(404).json({ success: false, error: "We couldn't find that train. Check the ID and try again.", code: "TRAIN_NOT_FOUND" });
    res.json(route);
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/speed", validate(trainSpeedSchema), async (req, res, next) => {
  try {
    const result = await trainService.updateTrainSpeed(req.params.id, req.body.speed_kmh);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/status", validate(trainStatusSchema), async (req, res, next) => {
  try {
    const result = await trainService.updateTrainStatus(req.params.id, req.body.status);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/reroute-decision", validate(rerouteDecisionSchema), async (req, res, next) => {
  try {
    const { decision } = req.body;
    const handled = decision === "accept"
      ? simulator.acceptReroute(req.params.id)
      : simulator.rejectReroute(req.params.id);
    if (!handled) {
      return res.status(404).json({ success: false, error: "There is no reroute suggestion awaiting a decision.", code: "REROUTE_NOT_FOUND" });
    }

    res.json({ train_id: req.params.id, decision });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const result = await trainService.deleteTrain(req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;

import { Router } from "express";
import * as trackService from "../services/trackService";
import { createTrackSchema, trackStatusSchema, validate } from "../middleware/validate";

const router = Router();

router.post("/", validate(createTrackSchema), async (req, res, next) => {
  try {
    const track = await trackService.createTrack(req.body);
    res.status(201).json(track);
  } catch (err) {
    next(err);
  }
});

router.get("/", async (_req, res, next) => {
  try {
    const tracks = await trackService.getAllTracks();
    res.json({ tracks });
  } catch (err) {
    next(err);
  }
});

router.get("/congested", async (_req, res, next) => {
  try {
    const tracks = await trackService.getCongestedTracks();
    res.json({ tracks });
  } catch (err) {
    next(err);
  }
});

router.get("/:segmentId", async (req, res, next) => {
  try {
    const track = await trackService.getTrack(req.params.segmentId);
    if (!track) return res.status(404).json({ success: false, error: "We couldn't find that track. Check the ID and try again.", code: "TRACK_NOT_FOUND" });
    res.json(track);
  } catch (err) {
    next(err);
  }
});

router.patch("/:segmentId/status", validate(trackStatusSchema), async (req, res, next) => {
  try {
    const result = await trackService.updateTrackStatus(req.params.segmentId, req.body.status);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.delete("/:segmentId", async (req, res, next) => {
  try {
    const result = await trackService.deleteTrack(req.params.segmentId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;

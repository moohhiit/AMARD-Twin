import { Router } from "express";
import { MaintenanceLogModel } from "../models/mongo/MaintenanceLog";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const alerts = await MaintenanceLogModel.find()
      .sort({ timestamp: -1 })
      .limit(20)
      .lean();
    res.json({ alerts });
  } catch (err) {
    next(err);
  }
});

export default router;

import mongoose, { Schema, Document } from "mongoose";

export interface IMaintenanceLogDocument extends Document {
  train_id: string;
  wear_level: number;
  message: string;
  timestamp: Date;
  created_at: Date;
  updated_at: Date;
}

const MaintenanceLogSchema = new Schema<IMaintenanceLogDocument>(
  {
    train_id: { type: String, required: true },
    wear_level: { type: Number, required: true },
    message: { type: String, required: true },
    timestamp: { type: Date, required: true },
  },
  { timestamps: true }
);

MaintenanceLogSchema.index({ train_id: 1, timestamp: -1 });
MaintenanceLogSchema.index({ timestamp: -1 });

export const MaintenanceLogModel = mongoose.model<IMaintenanceLogDocument>(
  "MaintenanceLog",
  MaintenanceLogSchema,
);

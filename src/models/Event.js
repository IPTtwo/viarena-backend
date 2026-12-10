import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Event title is required"],
      trim: true,
      minlength: 3,
      maxlength: 200,
    },
    category: { type: String, required: true, minlength: 2, maxlength: 80 },
    description: { type: String, default: "", maxlength: 10000 },
    venue: { type: String, required: true, minlength: 2, maxlength: 200 },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    deadline: { type: Date, required: true },
    capacity: {
      type: Number,
      required: true,
      min: 1,
      max: Number.MAX_SAFE_INTEGER,
      validate: {
        validator: Number.isInteger,
        message: "Capacity must be a whole number",
      },
    },
    registeredCount: { type: Number, default: 0, min: 0 },
    visibility: {
      type: String,
      enum: ["Draft", "Published"],
      default: "Draft",
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    coOrganizers: [
      {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        permissions: { type: [String], default: ["viewRegistrations"] },
      },
    ],
    cover: { type: String, default: "", maxlength: 1500000 },
    eligibility: { type: String, default: "", maxlength: 10000 },
    stream: {
      url: { type: String, default: "" },
      replayUrl: { type: String, default: "" },
      provider: { type: String, default: "YouTube" },
      status: {
        type: String,
        enum: ["Scheduled", "Live", "Ended"],
        default: "Scheduled",
      },
      scheduledAt: Date,
    },
  },
  { timestamps: true },
);
schema.index({ visibility: 1, start: 1 });
schema.index({ title: "text", description: "text" });
export default mongoose.model("Event", schema);

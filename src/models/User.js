import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Use a valid email address"],
      trim: true,
      unique: true,
    },
    studentId: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 40,
      unique: true,
    },
    passwordHash: { type: String, required: true, select: false },
    roles: {
      type: [String],
      default: ["Participant"],
      enum: ["Participant", "Organizer", "Admin"],
    },
    bio: { type: String, default: "", maxlength: 1000 },
    avatar: { type: String, default: "", maxlength: 1500000 },
    resetHash: String,
    resetExpires: Date,
  },
  { timestamps: true },
);
schema.set("toJSON", {
  transform: (_doc, obj) => {
    delete obj.passwordHash;
    delete obj.resetHash;
    delete obj.resetExpires;
    delete obj.__v;
    obj.id = String(obj._id);
    delete obj._id;
    return obj;
  },
});
export default mongoose.model("User", schema);

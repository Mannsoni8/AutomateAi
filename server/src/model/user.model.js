import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    firebaseUid: {
      type: String,
      default: undefined,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      select: false,
      default: null,
    },
    authProvider: {
      type: String,
      enum: ["local", "firebase", "google"],
      default: "local",
    },
    profilePicture: {
      type: String,
      default: "",
    },
    creditedOrders: { type: [String], default: [], select: false },
    credits: {
      type: Number,
      default: 100,
      min: 0,
    },
  },
  {
    timestamps: true,
  },
);

// Partial unique index: enforces unique firebaseUid ONLY when firebaseUid is a string,
// allowing multiple email/password users without a firebaseUid.
userSchema.index(
  { firebaseUid: 1 },
  {
    unique: true,
    partialFilterExpression: { firebaseUid: { $type: "string" } },
  },
);

const userModel = mongoose.model("User", userSchema);

export default userModel;

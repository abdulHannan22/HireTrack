const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    plan: { type: String, enum: ["Free", "Pro", "Premium"], default: "Free" },
    requestedPlan: { type: String, enum: ["Pro", "Premium"] },
    requestedAt: Date,
    planChangedAt: Date,
    firstname: {
      type: String,
      required: [true, "First name is required"],
      trim: true,
    },
    lastname: {
      type: String,
      required: [true, "Last name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please enter a valid email"],
    },
    password_hash: {
      type: String,
      required: true,
    },
  },

  { timestamps: true },
);

module.exports = mongoose.model("User", userSchema);

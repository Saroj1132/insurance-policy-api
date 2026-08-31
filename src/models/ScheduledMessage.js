const mongoose = require("mongoose");

const scheduledMessageSchema = new mongoose.Schema(
  {
    message: {
      type: String,
      required: [true, "Message is required"],
      trim: true,
    },
    day: {
      type: String,
      required: [true, "Day is required"],
      trim: true,
    },
    time: {
      type: String,
      required: [true, "Time is required"],
      trim: true,
      match: [/^\d{2}:\d{2}$/, "Time must be in HH:MM format"],
    },
    status: {
      type: String,
      enum: ["pending", "delivered", "failed"],
      default: "pending",
    },
    cronExpression: {
      type: String,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "scheduled_messages",
  }
);

module.exports = mongoose.model("ScheduledMessage", scheduledMessageSchema);

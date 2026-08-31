const mongoose = require("mongoose");

const userAccountSchema = new mongoose.Schema(
  {
    accountName: {
      type: String,
      required: [true, "Account name is required"],
      trim: true,
      index: true,
    },
    accountType: {
      type: String,
      trim: true,
      default: null,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "users",
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "user_accounts",
  }
);

module.exports = mongoose.model("UserAccount", userAccountSchema);

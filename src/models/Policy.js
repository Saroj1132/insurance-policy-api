const mongoose = require("mongoose");

const policySchema = new mongoose.Schema(
  {
    policyNumber: {
      type: String,
      required: [true, "Policy number is required"],
      trim: true,
    },
    policyStartDate: {
      type: Date,
      default: null,
    },
    policyEndDate: {
      type: Date,
      default: null,
    },
    policyMode: {
      type: Number,
      default: null,
    },
    policyType: {
      type: String,
      trim: true,
      default: null,
    },
    premiumAmountWritten: {
      type: Number,
      default: null,
    },
    premiumAmount: {
      type: Number,
      default: null,
    },
    producer: {
      type: String,
      trim: true,
      default: null,
    },
    csr: {
      type: String,
      trim: true,
      default: null,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LOB",
      required: true,
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Carrier",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    agentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Agent",
      required: true,
      index: true,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserAccount",
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "policies",
  }
);

policySchema.index({ policyNumber: 1 }, { unique: true });

module.exports = mongoose.model("Policy", policySchema);

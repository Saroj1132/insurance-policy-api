const mongoose = require("mongoose");

const lobSchema = new mongoose.Schema(
  {
    categoryName: {
      type: String,
      required: [true, "Category name is required"],
      trim: true,
      unique: true,
    },
  },
  {
    timestamps: true,
    collection: "lob",
  }
);

module.exports = mongoose.model("LOB", lobSchema);

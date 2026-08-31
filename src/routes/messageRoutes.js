const express = require("express");
const ScheduledMessage = require("../models/ScheduledMessage");
const {
  scheduleMessage,
  stopScheduledJob,
} = require("../services/schedulerService");

const router = express.Router();

router.post("/", async (req, res) => {
  const { message, day, time } = req.body;

  if (!message || String(message).trim() === "") {
    return res
      .status(400)
      .json({ success: false, message: '"message" field is required' });
  }
  if (!day || String(day).trim() === "") {
    return res
      .status(400)
      .json({ success: false, message: '"day" field is required' });
  }
  if (!time || String(time).trim() === "") {
    return res
      .status(400)
      .json({ success: false, message: '"time" field is required' });
  }
  if (!/^\d{2}:\d{2}$/.test(String(time).trim())) {
    return res.status(400).json({
      success: false,
      message: '"time" must be in HH:MM (24-hour) format, e.g. "14:30"',
    });
  }

  try {
    const doc = await scheduleMessage(
      message.trim(),
      day.trim(),
      time.trim(),
    );

    return res.status(201).json({
      success: true,
      message: "Message scheduled successfully",
      data: doc,
    });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }
});

router.get("/", async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
  const filter = {};
  if (status) filter.status = status;

  try {
    const total = await ScheduledMessage.countDocuments(filter);
    const messages = await ScheduledMessage.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit, 10))
      .lean();

    return res.status(200).json({
      success: true,
      total,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      data: messages,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error fetching messages",
      error: err.message,
    });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const doc = await ScheduledMessage.findById(req.params.id).lean();
    if (!doc) {
      return res
        .status(404)
        .json({ success: false, message: "Message not found" });
    }
    return res.status(200).json({ success: true, data: doc });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error fetching message",
      error: err.message,
    });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const doc = await ScheduledMessage.findById(req.params.id);
    if (!doc) {
      return res
        .status(404)
        .json({ success: false, message: "Message not found" });
    }

    stopScheduledJob(req.params.id);
    await ScheduledMessage.findByIdAndDelete(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Scheduled message cancelled and deleted",
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error deleting message",
      error: err.message,
    });
  }
});

module.exports = router;

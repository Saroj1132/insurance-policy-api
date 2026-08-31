const express = require("express");
const { getCurrentUsage, isMonitoring } = require("../services/cpuMonitor");

const router = express.Router();

router.get("/status", (_req, res) => {
  return res.status(200).json({
    success: true,
    cpuUsage: getCurrentUsage(),
    monitorActive: isMonitoring(),
    threshold: parseFloat(process.env.CPU_THRESHOLD ?? "70"),
    checkIntervalMs: parseInt(process.env.CPU_CHECK_INTERVAL ?? "5000", 10),
  });
});

module.exports = router;

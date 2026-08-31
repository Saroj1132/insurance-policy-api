const envFile = process.env.NODE_ENV === "test" ? ".env.test" : ".env";
require("dotenv").config({ path: envFile });

const express = require("express");
const { connectDB } = require("./config/database");
const { startMonitoring, stopMonitoring } = require("./services/cpuMonitor");
const { stopAllJobs } = require("./services/schedulerService");

const uploadRoutes = require("./routes/uploadRoutes");
const policyRoutes = require("./routes/policyRoutes");
const messageRoutes = require("./routes/messageRoutes");
const cpuRoutes = require("./routes/cpuRoutes");

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use("/api/upload", uploadRoutes);
app.use("/api/policies", policyRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/cpu", cpuRoutes);

app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

app.use((err, _req, res, _next) => {
  console.error("[Error]", err.message);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error",
  });
});

const PORT = parseInt(process.env.PORT ?? "3000", 10);

async function startServer() {
  await connectDB();

  const server = app.listen(PORT, () => {
    console.log(
      `Server running on port ${PORT} [${process.env.NODE_ENV || "development"}]`
    );
  });

  if (process.env.NODE_ENV !== "test") {
    startMonitoring();
  }

  const shutdown = async (signal) => {
    console.log(`\n[${signal}] Shutting down gracefully...`);
    stopMonitoring();
    stopAllJobs();
    server.close(async () => {
      const { disconnectDB } = require("./config/database");
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error("Failed to start server:", err.message);
    process.exit(1);
  });
}

module.exports = { app, startServer };

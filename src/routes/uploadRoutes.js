const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { Worker } = require("worker_threads");

const router = express.Router();

const uploadDir = path.join(__dirname, "../../tmp/uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${unique}-${file.originalname}`);
  },
});

const fileFilter = (_req, file, cb) => {
  const allowed = [".csv", ".xlsx"];
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowed.includes(ext)) return cb(null, true);
  cb(new Error(`Unsupported file type: ${ext}. Only CSV and XLSX are accepted.`));
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024 },
});

function runWorker(filePath, mongoUri) {
  return new Promise((resolve, reject) => {
    const workerPath = path.join(__dirname, "../workers/csvWorker.js");

    const worker = new Worker(workerPath, {
      workerData: { filePath, mongoUri },
    });

    const progressLog = [];

    worker.on("message", (msg) => {
      if (msg.type === "progress") {
        progressLog.push(msg);
      } else if (msg.type === "done") {
        resolve({ ...msg, progressLog });
      } else if (msg.type === "error") {
        reject(new Error(msg.message));
      }
    });

    worker.on("error", reject);
    worker.on("exit", (code) => {
      if (code !== 0) reject(new Error(`Worker exited with code ${code}`));
    });
  });
}

router.post("/", upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'No file uploaded. Send the file under the "file" field.',
    });
  }

  const filePath = req.file.path;
  const mongoUri = process.env.MONGODB_URI;

  try {
    const result = await runWorker(filePath, mongoUri);
    fs.unlink(filePath, () => {});

    return res.status(200).json({
      success: true,
      message: "File processed successfully via worker thread",
      inserted: result.inserted,
      skipped: result.skipped,
      errors: result.errors,
    });
  } catch (err) {
    fs.unlink(filePath, () => {});

    return res.status(500).json({
      success: false,
      message: "Worker thread processing failed",
      error: err.message,
    });
  }
});

router.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
});

module.exports = router;

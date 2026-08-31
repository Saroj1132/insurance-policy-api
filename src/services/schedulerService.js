const cron = require("node-cron");
const ScheduledMessage = require("../models/ScheduledMessage");

const DAY_NAME_MAP = {
  sunday: "0",
  sun: "0",
  monday: "1",
  mon: "1",
  tuesday: "2",
  tue: "2",
  wednesday: "3",
  wed: "3",
  thursday: "4",
  thu: "4",
  friday: "5",
  fri: "5",
  saturday: "6",
  sat: "6",
};

const _activeJobs = new Map();

function resolveCronDay(day) {
  if (!day) return null;
  const lower = day.trim().toLowerCase();

  if (lower === "*") return "*";
  if (DAY_NAME_MAP[lower] !== undefined) return DAY_NAME_MAP[lower];
  if (/^[0-6]$/.test(lower)) return lower;
  if (/^\d{4}-\d{2}-\d{2}$/.test(lower)) return null;

  return null;
}

function buildCronExpression(time, day) {
  const [hour, minute] = time.split(":");
  const dow = resolveCronDay(day);

  if (dow === null) {
    return `${minute} ${hour} * * *`;
  }

  return `${minute} ${hour} * * ${dow}`;
}

function validateTime(time) {
  if (!/^\d{2}:\d{2}$/.test(time)) return false;
  const [hh, mm] = time.split(":").map(Number);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

async function scheduleMessage(message, day, time) {
  if (!message || !message.trim()) throw new Error("Message is required");
  if (!day || !day.trim()) throw new Error("Day is required");
  if (!validateTime(time)) throw new Error("Time must be in HH:MM format");

  const cronExpression = buildCronExpression(time, day);
  const isDateBased = /^\d{4}-\d{2}-\d{2}$/.test(day.trim());

  const doc = await ScheduledMessage.create({
    message: message.trim(),
    day: day.trim(),
    time: time.trim(),
    cronExpression,
    status: "pending",
  });

  const docId = doc._id.toString();

  const task = cron.schedule(cronExpression, async () => {
    try {
      if (isDateBased) {
        const today = new Date().toISOString().split("T")[0];
        const targetDate = day.trim();
        if (today !== targetDate) return;
        stopScheduledJob(docId);
      }

      await ScheduledMessage.findByIdAndUpdate(doc._id, {
        status: "delivered",
        deliveredAt: new Date(),
      });

      console.log(
        `[Scheduler] Message delivered — id: ${docId}, message: "${message}"`
      );
    } catch (err) {
      console.error(
        `[Scheduler] Failed to deliver message ${docId}:`,
        err.message
      );
      await ScheduledMessage.findByIdAndUpdate(doc._id, {
        status: "failed",
      }).catch(() => {});
    }
  });

  _activeJobs.set(docId, task);

  console.log(
    `[Scheduler] Scheduled message id=${docId}  cron="${cronExpression}"  day="${day}"  time="${time}"`
  );

  return doc;
}

function stopScheduledJob(id) {
  const task = _activeJobs.get(String(id));
  if (task) {
    task.stop();
    _activeJobs.delete(String(id));
    console.log(`[Scheduler] Job stopped — id: ${id}`);
  }
}

function stopAllJobs() {
  for (const [id, task] of _activeJobs) {
    task.stop();
    console.log(`[Scheduler] Job stopped — id: ${id}`);
  }
  _activeJobs.clear();
}

function activeJobCount() {
  return _activeJobs.size;
}

module.exports = {
  scheduleMessage,
  stopScheduledJob,
  stopAllJobs,
  activeJobCount,
  buildCronExpression,
};

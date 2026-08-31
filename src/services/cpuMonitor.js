const os = require("os");

let _intervalId = null;
let _prevCpuTimes = null;
let _latestUsage = 0;
let _monitorActive = false;

function getCpuTimes() {
  return os.cpus().map((cpu) => {
    const times = cpu.times;
    const total = Object.values(times).reduce((a, b) => a + b, 0);
    return { idle: times.idle, total };
  });
}

function computeUsage(prev, curr) {
  let totalIdle = 0;
  let totalDiff = 0;

  for (let i = 0; i < curr.length; i++) {
    const idleDiff = curr[i].idle - (prev[i]?.idle || 0);
    const totalDiff2 = curr[i].total - (prev[i]?.total || 0);
    totalIdle += idleDiff;
    totalDiff += totalDiff2;
  }

  if (totalDiff === 0) return 0;
  const idleFraction = totalIdle / totalDiff;
  return parseFloat(((1 - idleFraction) * 100).toFixed(2));
}

function startMonitoring(options = {}) {
  if (_monitorActive) return;

  const threshold =
    options.threshold ?? parseFloat(process.env.CPU_THRESHOLD ?? "70");
  const interval =
    options.interval ??
    parseInt(process.env.CPU_CHECK_INTERVAL ?? "5000", 10);
  const onHigh = options.onHigh ?? null;

  _prevCpuTimes = getCpuTimes();
  _monitorActive = true;

  _intervalId = setInterval(() => {
    const curr = getCpuTimes();
    _latestUsage = computeUsage(_prevCpuTimes, curr);
    _prevCpuTimes = curr;

    console.log(
      `[CPU Monitor] Current usage: ${_latestUsage}% (threshold: ${threshold}%)`
    );

    if (_latestUsage >= threshold) {
      console.warn(
        `[CPU Monitor] Usage ${_latestUsage}% >= threshold ${threshold}%. Restarting server...`
      );

      stopMonitoring();

      if (typeof onHigh === "function") {
        onHigh(_latestUsage);
      } else {
        process.exit(1);
      }
    }
  }, interval);

  if (_intervalId.unref) _intervalId.unref();

  console.log(
    `[CPU Monitor] Started — threshold: ${threshold}%, interval: ${interval}ms`
  );
}

function stopMonitoring() {
  if (_intervalId) {
    clearInterval(_intervalId);
    _intervalId = null;
    _monitorActive = false;
    console.log("[CPU Monitor] Stopped");
  }
}

function getCurrentUsage() {
  return _latestUsage;
}

function isMonitoring() {
  return _monitorActive;
}

module.exports = { startMonitoring, stopMonitoring, getCurrentUsage, isMonitoring };

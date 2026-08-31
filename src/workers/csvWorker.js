const { workerData, parentPort } = require("worker_threads");
const fs = require("fs");
const csv = require("csv-parser");
const mongoose = require("mongoose");

function parseDate(value) {
  if (!value || value.trim() === "") return null;
  const d = new Date(value.trim());
  return isNaN(d.getTime()) ? null : d;
}

function parseNumber(value) {
  if (value === undefined || value === null || String(value).trim() === "")
    return null;
  const n = parseFloat(String(value).replace(/,/g, ""));
  return isNaN(n) ? null : n;
}

async function upsertOne(Model, query, data) {
  const doc = await Model.findOneAndUpdate(
    query,
    { $setOnInsert: data },
    { upsert: true, new: true }
  );
  return doc._id;
}

async function processCSV(filePath, mongoUri) {
  const conn = await mongoose.createConnection(mongoUri, {
    serverSelectionTimeoutMS: 10000,
  });

  const agentSchema = require("../models/Agent").schema;
  const userSchema = require("../models/User").schema;
  const userAccountSchema = require("../models/UserAccount").schema;
  const lobSchema = require("../models/LOB").schema;
  const carrierSchema = require("../models/Carrier").schema;
  const policySchema = require("../models/Policy").schema;

  const Agent = conn.model("Agent", agentSchema);
  const User = conn.model("User", userSchema);
  const UserAccount = conn.model("UserAccount", userAccountSchema);
  const LOB = conn.model("LOB", lobSchema);
  const Carrier = conn.model("Carrier", carrierSchema);
  const Policy = conn.model("Policy", policySchema);

  const rows = await new Promise((resolve, reject) => {
    const results = [];
    fs.createReadStream(filePath)
      .pipe(csv({ trim: true }))
      .on("data", (row) => results.push(row))
      .on("end", () => resolve(results))
      .on("error", reject);
  });

  const total = rows.length;
  let inserted = 0;
  let skipped = 0;
  const errors = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    try {
      const agentName = (row["agent"] || "").trim();
      if (!agentName) throw new Error("Missing agent name");

      const agentId = await upsertOne(Agent, { agentName }, { agentName });

      const firstName = (row["firstname"] || "").trim();
      if (!firstName) throw new Error("Missing firstname");

      const email = (row["email"] || "").trim().toLowerCase() || null;
      const phone = (row["phone"] || "").trim() || null;
      const address = (row["address"] || "").trim() || null;
      const state = (row["state"] || "").trim() || null;
      const zip = (row["zip"] || "").trim() || null;
      const gender = (row["gender"] || "").trim() || null;
      const userType = (row["userType"] || "").trim() || null;
      const city = (row["city"] || "").trim() || null;
      const dob = parseDate(row["dob"]);

      const userQuery = email
        ? { email }
        : { firstName, dob: dob || undefined };
      const userId = await upsertOne(User, userQuery, {
        firstName,
        dob,
        address,
        phone,
        state,
        zip,
        email,
        gender,
        userType,
        city,
      });

      const accountName = (row["account_name"] || "").trim() || null;
      const accountType = (row["account_type"] || "").trim() || null;

      let accountId = null;
      if (accountName) {
        accountId = await upsertOne(
          UserAccount,
          { accountName, userId },
          { accountName, accountType, userId }
        );
      }

      const categoryName = (row["category_name"] || "").trim();
      if (!categoryName) throw new Error("Missing category_name");

      const categoryId = await upsertOne(
        LOB,
        { categoryName },
        { categoryName }
      );

      const companyName = (row["company_name"] || "").trim();
      if (!companyName) throw new Error("Missing company_name");

      const companyId = await upsertOne(
        Carrier,
        { companyName },
        { companyName }
      );

      const policyNumber = (row["policy_number"] || "").trim();
      if (!policyNumber) throw new Error("Missing policy_number");

      const policyData = {
        policyNumber,
        policyStartDate: parseDate(row["policy_start_date"]),
        policyEndDate: parseDate(row["policy_end_date"]),
        policyMode: parseNumber(row["policy_mode"]),
        policyType: (row["policy_type"] || "").trim() || null,
        premiumAmountWritten: parseNumber(row["premium_amount_written"]),
        premiumAmount: parseNumber(row["premium_amount"]),
        producer: (row["producer"] || "").trim() || null,
        csr: (row["csr"] || "").trim() || null,
        categoryId,
        companyId,
        userId,
        agentId,
        accountId,
      };

      const existing = await Policy.findOne({ policyNumber });
      if (existing) {
        skipped++;
      } else {
        await Policy.create(policyData);
        inserted++;
      }
    } catch (err) {
      errors.push({ row: i + 1, message: err.message });
    }

    if ((i + 1) % 50 === 0 || i === rows.length - 1) {
      parentPort.postMessage({ type: "progress", processed: i + 1, total });
    }
  }

  await conn.close();

  parentPort.postMessage({ type: "done", inserted, skipped, errors });
}

processCSV(workerData.filePath, workerData.mongoUri).catch((err) => {
  parentPort.postMessage({ type: "error", message: err.message });
  process.exit(1);
});

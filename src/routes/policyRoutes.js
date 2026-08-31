const express = require("express");
const Policy = require("../models/Policy");
const User = require("../models/User");
const Agent = require("../models/Agent");
const LOB = require("../models/LOB");
const Carrier = require("../models/Carrier");
const UserAccount = require("../models/UserAccount");

const router = express.Router();

router.get("/search", async (req, res) => {
  const { username, page = 1, limit = 20 } = req.query;

  if (!username || username.trim() === "") {
    return res.status(400).json({
      success: false,
      message: 'Query parameter "username" is required',
    });
  }

  try {
    const users = await User.find({
      firstName: { $regex: username.trim(), $options: "i" },
    }).select("_id firstName email");

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: `No users found matching "${username}"`,
        data: [],
      });
    }

    const userIds = users.map((u) => u._id);
    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const total = await Policy.countDocuments({ userId: { $in: userIds } });

    const policies = await Policy.find({ userId: { $in: userIds } })
      .populate(
        "userId",
        "firstName email phone address state zip dob gender userType city"
      )
      .populate("agentId", "agentName")
      .populate("categoryId", "categoryName")
      .populate("companyId", "companyName")
      .populate("accountId", "accountName accountType")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit, 10))
      .lean();

    return res.status(200).json({
      success: true,
      query: username,
      total,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      data: policies,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error searching policies",
      error: err.message,
    });
  }
});

router.get("/aggregate", async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

  try {
    const pipeline = [
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: "$user" },
      {
        $lookup: {
          from: "lob",
          localField: "categoryId",
          foreignField: "_id",
          as: "category",
        },
      },
      { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "carriers",
          localField: "companyId",
          foreignField: "_id",
          as: "carrier",
        },
      },
      { $unwind: { path: "$carrier", preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: "$userId",
          firstName: { $first: "$user.firstName" },
          email: { $first: "$user.email" },
          phone: { $first: "$user.phone" },
          state: { $first: "$user.state" },
          userType: { $first: "$user.userType" },
          totalPolicies: { $sum: 1 },
          totalPremium: { $sum: { $ifNull: ["$premiumAmount", 0] } },
          categories: {
            $push: {
              categoryName: "$category.categoryName",
              premium: { $ifNull: ["$premiumAmount", 0] },
            },
          },
          carriers: {
            $push: {
              companyName: "$carrier.companyName",
              premium: { $ifNull: ["$premiumAmount", 0] },
            },
          },
          earliestStartDate: { $min: "$policyStartDate" },
          latestEndDate: { $max: "$policyEndDate" },
        },
      },
      { $sort: { totalPolicies: -1 } },
    ];

    const countResult = await Policy.aggregate([
      ...pipeline,
      { $count: "total" },
    ]);
    const total = countResult[0]?.total || 0;

    const results = await Policy.aggregate([
      ...pipeline,
      { $skip: skip },
      { $limit: parseInt(limit, 10) },
    ]);

    const formatted = results.map((item) => {
      const categoryBreakdown = {};
      item.categories.forEach(({ categoryName, premium }) => {
        const key = categoryName || "Unknown";
        if (!categoryBreakdown[key])
          categoryBreakdown[key] = { count: 0, totalPremium: 0 };
        categoryBreakdown[key].count++;
        categoryBreakdown[key].totalPremium = parseFloat(
          (categoryBreakdown[key].totalPremium + premium).toFixed(2)
        );
      });

      const carrierBreakdown = {};
      item.carriers.forEach(({ companyName, premium }) => {
        const key = companyName || "Unknown";
        if (!carrierBreakdown[key])
          carrierBreakdown[key] = { count: 0, totalPremium: 0 };
        carrierBreakdown[key].count++;
        carrierBreakdown[key].totalPremium = parseFloat(
          (carrierBreakdown[key].totalPremium + premium).toFixed(2)
        );
      });

      return {
        userId: item._id,
        firstName: item.firstName,
        email: item.email,
        phone: item.phone,
        state: item.state,
        userType: item.userType,
        totalPolicies: item.totalPolicies,
        totalPremium: parseFloat(item.totalPremium.toFixed(2)),
        earliestStartDate: item.earliestStartDate,
        latestEndDate: item.latestEndDate,
        categoryBreakdown,
        carrierBreakdown,
      };
    });

    return res.status(200).json({
      success: true,
      total,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      data: formatted,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error aggregating policies",
      error: err.message,
    });
  }
});

router.get("/:policyNumber", async (req, res) => {
  try {
    const policy = await Policy.findOne({
      policyNumber: req.params.policyNumber,
    })
      .populate(
        "userId",
        "firstName email phone address state zip dob gender userType city"
      )
      .populate("agentId", "agentName")
      .populate("categoryId", "categoryName")
      .populate("companyId", "companyName")
      .populate("accountId", "accountName accountType")
      .lean();

    if (!policy) {
      return res.status(404).json({
        success: false,
        message: `Policy "${req.params.policyNumber}" not found`,
      });
    }

    return res.status(200).json({ success: true, data: policy });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error fetching policy",
      error: err.message,
    });
  }
});

router.get("/", async (req, res) => {
  const { page = 1, limit = 20, category, carrier, state } = req.query;
  const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

  try {
    const matchStage = {};

    if (category) {
      const lob = await LOB.findOne({
        categoryName: { $regex: category, $options: "i" },
      });
      if (lob) matchStage.categoryId = lob._id;
      else return res.status(200).json({ success: true, total: 0, data: [] });
    }

    if (carrier) {
      const car = await Carrier.findOne({
        companyName: { $regex: carrier, $options: "i" },
      });
      if (car) matchStage.companyId = car._id;
      else return res.status(200).json({ success: true, total: 0, data: [] });
    }

    if (state) {
      const users = await User.find({
        state: { $regex: state, $options: "i" },
      }).select("_id");
      matchStage.userId = { $in: users.map((u) => u._id) };
    }

    const total = await Policy.countDocuments(matchStage);
    const policies = await Policy.find(matchStage)
      .populate("userId", "firstName email phone state city")
      .populate("agentId", "agentName")
      .populate("categoryId", "categoryName")
      .populate("companyId", "companyName")
      .populate("accountId", "accountName accountType")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit, 10))
      .lean();

    return res.status(200).json({
      success: true,
      total,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      data: policies,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error fetching policies",
      error: err.message,
    });
  }
});

module.exports = router;

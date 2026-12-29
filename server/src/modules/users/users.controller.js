import * as usersService from "./users.service.js";
import { cq, cm } from "../../config/convexClient.js";
import { api } from "../../../convex/_generated/api.js";

// GET /api/users/me
export const getMe = async (req, res, next) => {
  try {
    const userId = req.user.id; // from requireAuth middleware
    const data = await usersService.getMe(userId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/users/me
export const updateMe = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const userType = req.user.user_type; // from requireAuth middleware
    const data = await usersService.updateMe(userId, req.body, userType);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/users/me/profile-complete
export const completeProfile = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const data = await usersService.completeProfile(userId, req.body);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/users/me/manager-profile-complete
export const completeManagerProfile = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const data = await usersService.completeManagerProfile(userId, req.body);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// GET /api/users/me/hostels
export const getMyHostels = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const data = await usersService.getMyHostels(userId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// GET /api/users
export const listUsers = async (req, res, next) => {
  try {
    const data = await usersService.listUsers();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// POST /api/users (Admin explicit creation)
export const createAdmin = async (req, res, next) => {
  try {
    const data = await usersService.createAdmin(req.body);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// GET /api/users/:id
export const getUserById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const data = await usersService.getUserById(id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/users/:id
export const adminUpdateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const data = await usersService.adminUpdateUser(id, req.body);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/users/:id/suspension   body { suspended: boolean, reason?: string }   (admin only)
export const setUserSuspension = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { suspended, reason } = req.body;

    // An admin can't lock themselves out, and the last active admin can never be suspended.
    if (suspended && id === req.user.id) {
      return res.status(400).json({ success: false, message: "You can't suspend your own account" });
    }
    const target = await cq(api.users.getMeWithRoom, { id });
    if (!target) return res.status(404).json({ success: false, message: "User not found" });
    if (suspended && target.user_type === "ADMIN") {
      const all = await cq(api.users.listAll, {});
      const activeAdmins = all.filter((u) => u.user_type === "ADMIN" && !u.suspended_at && u.id !== id);
      if (activeAdmins.length === 0) {
        return res.status(400).json({ success: false, message: "At least one active admin is required" });
      }
    }

    const data = await cm(api.users.setSuspended, { id, suspended, reason, actorId: req.user.id });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// GET /api/users/:id/detail   (admin only): profile plus booking and hostel summary
export const getUserDetail = async (req, res, next) => {
  try {
    const data = await cq(api.users.adminDetail, { id: req.params.id });
    if (!data) return res.status(404).json({ success: false, message: "User not found" });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

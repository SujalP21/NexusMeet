import bcrypt from "bcrypt";
import { createHash, randomBytes } from "node:crypto";
import { User } from "../models/user.model.js";
import { Meeting } from "../models/meeting.model.js";
import { Recap } from "../models/recap.model.js";

const digest = value => createHash("sha256").update(value).digest("hex");
const hasText = value => typeof value === "string" && Boolean(value.trim());

export async function login(req, res) {
    const { username, password } = req.body;
    if (!hasText(username) || !hasText(password)) return res.status(400).json({ message: "Enter a username and password." });
    const user = await User.findOne({ username });
    if (!user || !await bcrypt.compare(password, user.password)) return res.status(401).json({ message: "Invalid username or password." });
    const token = randomBytes(32).toString("hex");
    user.token = digest(token);
    user.tokenExpiresAt = new Date(Date.now() + 7 * 86400000);
    await user.save();
    res.json({ token });
}

export async function register(req, res) {
    const { name, username, password } = req.body;
    if (![name, username, password].every(hasText)) return res.status(400).json({ message: "Complete all fields." });
    try {
        await User.create({ name, username, password: await bcrypt.hash(password, 10) });
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ message: "Username already taken." });
        throw error;
    }
    res.status(201).json({ message: "Account created. Sign in to continue." });
}

export function resolveSession(token) {
    return typeof token === "string" && /^[a-f0-9]{64}$/i.test(token)
        ? User.findOne({ token: digest(token), tokenExpiresAt: { $gt: new Date() } }) : null;
}

export async function requireSession(req, res, next) {
    const user = await resolveSession(/^Bearer (.+)$/i.exec(req.get("authorization") || "")?.[1]);
    if (!user) return res.status(401).json({ message: "Sign in again to continue." });
    req.user = user;
    next();
}

export async function logout(req, res) {
    await User.updateOne({ _id: req.user._id, token: req.user.token }, { $unset: { token: 1, tokenExpiresAt: 1 } });
    res.sendStatus(204);
}

export async function getUserHistory(req, res) {
    res.json(await Meeting.find({ user_id: req.user.username }).sort({ date: -1 }));
}

export function getProfile(req, res) {
    const { name, username } = req.user;
    res.json({ name, username });
}

export async function updateProfile(req, res) {
    const name = typeof req.body?.name === "string" && req.body.name.trim();
    if (!name || name.length > 80) return res.status(400).json({ message: "Use a name between 1 and 80 characters." });
    await User.updateOne({ _id: req.user._id }, { $set: { name } });
    res.json({ name, username: req.user.username });
}

export async function getRecaps(req, res) {
    res.json(await Recap.find({ owner: req.user._id }).select("roomCode entries savedAt").sort({ savedAt: -1 }));
}

export async function addToHistory(req, res) {
    const code = req.body.meeting_code;
    if (!hasText(code) || code.length > 128) return res.status(400).json({ message: "Invalid meeting code." });
    await Meeting.create({ user_id: req.user.username, meetingCode: code });
    res.status(201).json({ message: "Room saved." });
}

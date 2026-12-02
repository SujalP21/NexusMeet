import { Router } from "express";
import { addToHistory, getUserHistory, getRecaps, getProfile, updateProfile, login, logout, register, requireSession } from "../controllers/user.controller.js";

const router = Router();
const handle = handler => (req, res, next) => handler(req, res, next).catch(next);

router.post("/login", handle(login));
router.post("/register", handle(register));
router.use(handle(requireSession));
router.get("/profile", getProfile);
router.patch("/profile", handle(updateProfile));
router.post("/logout", handle(logout));
router.post("/add_to_activity", handle(addToHistory));
router.get("/get_all_activity", handle(getUserHistory));
router.get("/recaps", handle(getRecaps));
router.use((error, req, res, next) => {
    res.status(500).json({ message: "Account service temporarily unavailable." });
});
export default router;

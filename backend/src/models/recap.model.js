import mongoose from "mongoose";

const recapSchema = new mongoose.Schema({
    owner: { type: mongoose.Schema.Types.ObjectId, required: true },
    sessionId: { type: String, required: true },
    roomCode: { type: String, required: true },
    savedAt: { type: Date, required: true },
    entries: [{ _id: false, id: String, kind: String, text: String, author: String }]
});
recapSchema.index({ owner: 1, sessionId: 1 }, { unique: true });
export const Recap = mongoose.model("Recap", recapSchema);

import { randomUUID } from "node:crypto";
import { Recap } from "../models/recap.model.js";
import { resolveSession } from "./user.controller.js";

const kinds = new Set(["note", "decision", "next"]);
export const newBoard = () => ({ sessionId: randomUUID(), revision: 0, entries: [] });

export function changeBoard(board, change, author) {
    if (!kinds.has(change?.kind)) return "Choose a valid note type.";
    if (change.action === "add") {
        const text = typeof change.text === "string" && change.text.trim();
        if (!text || text.length > 600) return "Use 1 to 600 characters.";
        if (board.entries.length >= 50) return "This room already has 50 notes.";
        board.entries.push({ id: randomUUID(), text, kind: change.kind, author });
    } else if (change.action === "classify") {
        const entry = board.entries.find(item => item.id === change.id);
        if (!entry) return "Note no longer available.";
        if (entry.kind === change.kind) return;
        entry.kind = change.kind;
    } else return "Unknown note action.";
    board.revision++;
}

export async function saveSnapshot(token, roomCode, board) {
    const { sessionId, revision } = board;
    const entries = board.entries.map(item => ({ ...item }));
    if (!entries.length) return { error: "Add a note before saving." };
    const user = await resolveSession(token);
    if (!user) return { error: "Your session expired. Sign in again to save a recap." };
    await Recap.updateOne({ owner: user._id, sessionId }, {
        $set: { roomCode, entries, savedAt: new Date() }
    }, { upsert: true });
    return { revision, sessionId };
}

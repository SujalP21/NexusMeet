import { Server } from "socket.io";
import { createHmac } from "node:crypto";
import { newBoard, changeBoard, saveSnapshot } from "./roomNotes.js";

function iceServers(id) {
    const servers = [{ urls: "stun:stun.l.google.com:19302" }];
    const urls = (process.env.TURN_URLS || "").split(",").map(url => url.trim()).filter(url => /^turns?:/.test(url));
    if (urls.length && process.env.TURN_SECRET) {
        const username = Math.floor(Date.now() / 1000) + 3600 + ":" + id;
        const credential = createHmac("sha1", process.env.TURN_SECRET).update(username).digest("base64");
        servers.push({ urls, username, credential });
    }
    return servers;
}

function readMedia(value) {
    if (!value || !["audio", "video", "screen"].every(key => typeof value[key] === "boolean")) return null;
    return { audio: value.audio, video: value.video, screen: value.screen };
}

export function connectToSocket(server) {
    const io = new Server(server, { cors: { origin: "*" }, maxHttpBufferSize: 65536 });
    const rooms = new Map();
    io.on("connection", socket => {
        let room;
        let name;
        socket.on("join-call", payload => {
            if (room || typeof payload?.roomId !== "string") return;
            const id = payload.roomId;
            if (!id || id.length > 128 || /[\/\\?#\u0000-\u001f]/.test(id)) return;
            room = id;
            name = typeof payload.username === "string" && payload.username.trim().slice(0, 80) || "Guest";
            if (!rooms.has(room)) rooms.set(room, { members: new Map(), media: new Map(), messages: [], board: newBoard() });
            const { members, media, messages, board } = rooms.get(room);
            members.set(socket.id, name);
            const initialMedia = readMedia(payload.media);
            if (initialMedia) media.set(socket.id, initialMedia);
            const channel = "meeting:" + room;
            socket.join(channel);
            socket.emit("ice-config", iceServers(socket.id));
            socket.emit("notes-board", board);
            io.to(channel).emit("user-joined", socket.id, [...members.keys()], Object.fromEntries(members));
            io.to(channel).emit("room-media", Object.fromEntries(media));
            for (const entry of messages) socket.emit("chat-message", ...entry);
        });
        socket.on("media-change", payload => {
            const state = rooms.get(room);
            const media = readMedia(payload);
            if (!state?.members.has(socket.id) || !media) return;
            state.media.set(socket.id, media);
            socket.to("meeting:" + room).emit("participant-media", socket.id, media);
        });
        socket.on("notes-change", (change, ack) => {
            const state = rooms.get(room);
            if (!state?.members.has(socket.id) || typeof ack !== "function") return;
            const error = changeBoard(state.board, change, name);
            if (!error) io.to("meeting:" + room).emit("notes-board", state.board);
            ack({ error });
        });
        socket.on("notes-save", async (token, ack) => {
            const state = rooms.get(room);
            if (!state?.members.has(socket.id) || typeof ack !== "function") return;
            try { ack(await saveSnapshot(token, room, state.board)); }
            catch { ack({ error: "Recap could not be saved. Try again." }); }
        });
        socket.on("signal", (target, data) => {
            if (!rooms.get(room)?.members.has(target) || target === socket.id || typeof data !== "string") return;
            try {
                const signal = JSON.parse(data);
                if (!signal?.ice && !(["offer", "answer"].includes(signal?.sdp?.type) && typeof signal.sdp.sdp === "string")) return;
                io.to(target).emit("signal", socket.id, data);
            } catch { /* Ignore malformed signaling data. */ }
        });
        socket.on("chat-message", data => {
            const state = rooms.get(room);
            if (!state || typeof data !== "string" || !data.trim() || data.length > 4000) return;
            const entry = [data.trim(), name, socket.id];
            state.messages.push(entry);
            if (state.messages.length > 100) state.messages.shift();
            io.to("meeting:" + room).emit("chat-message", ...entry);
        });
        socket.on("disconnect", () => {
            const state = rooms.get(room);
            if (!state) return;
            state.members.delete(socket.id);
            state.media.delete(socket.id);
            if (!state.members.size) rooms.delete(room);
            else io.to("meeting:" + room).emit("user-left", socket.id);
        });
    });
    return io;
}

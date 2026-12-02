import dotenv from "dotenv";
dotenv.config();

import express from "express";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

import mongoose from "mongoose";
import { connectToSocket } from "./controllers/socketManager.js";

import cors from "cors";
import userRoutes from "./routes/users.routes.js";

const app = express();
const server = createServer(app);
const io = connectToSocket(server);

app.set("port", (process.env.PORT || 8000))
app.use(cors());
app.use(express.json({ limit: "40kb" }));
app.use(express.urlencoded({ limit: "40kb", extended: true }));

app.use("/api/v1/users", userRoutes);

const localPreview = process.argv.includes("--preview");
if (localPreview) {
    const build = fileURLToPath(new URL("../../frontend/build/", import.meta.url));
    app.use(express.static(build));
    app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => res.sendFile("index.html", { root: build }));
}

const start = async () => {
    const connectionDb = await mongoose.connect(process.env.MONGO_URI);

    console.log(`MONGO Connected DB HOst: ${connectionDb.connection.host}`)
    server.listen(localPreview ? 8000 : app.get("port"), localPreview ? "127.0.0.1" : undefined, () => {
        console.log("NexusMeet listening on port", server.address().port)
    });



}



start();

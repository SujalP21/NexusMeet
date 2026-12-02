import http from "node:http";
import express from "../../backend/node_modules/express/index.js";
import { fileURLToPath } from "node:url";
import { connectToSocket } from "../../backend/src/controllers/socketManager.js";

const app = express();
const build = process.env.BUILD_PATH || fileURLToPath(new URL("../build/", import.meta.url));
app.use(express.static(build));
app.get("*", (req, res) => res.sendFile("index.html", { root: build }));
const server = http.createServer(app);
connectToSocket(server);
server.listen(Number(process.env.E2E_PORT || 8000), "127.0.0.1");

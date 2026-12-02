# NexusMeet

NexusMeet is a full-stack video meeting platform built with React, Node.js, Socket.IO, MongoDB, and native WebRTC. It is designed around fast room entry, a device-ready lobby, real-time peer-to-peer calls, meeting chat, screen sharing, and account-based meeting history.

The product experience has been refined into a calm, premium collaboration interface with a dark meeting-room system, clear status feedback, polished dashboards, and responsive layouts across desktop and mobile.

## Preview

[Open the live demo](https://nexusmeet-delta.vercel.app/)

### Landing page

![NexusMeet landing page](frontend/screenshots/landing_page.png)

### Authentication

![NexusMeet authentication page](frontend/screenshots/AuthPage.png)

### Meeting walkthrough

![Two guests joining a room and exchanging messages](frontend/screenshots/meeting-demo.gif)

The walkthrough uses two browser sessions with simulated cameras and microphones.

## Highlights

- Instant room entry with shareable meeting URLs and room codes.
- Device-ready lobby with local camera preview before joining.
- Peer-to-peer video and audio using the browser WebRTC API.
- Reliable real-time signaling and chat through Socket.IO.
- Screen sharing with restore-to-camera behavior after presenting.
- Account login and registration with secure password hashing.
- A dedicated profile page for editing the display name used in the meeting lobby.
- Meeting history for returning to recent rooms and opening saved recaps.
- Shared notes, decisions, and next steps for participants in the same call.
- Polished responsive UI across landing, auth, dashboard, history, and meeting pages.

## Product Experience

NexusMeet focuses on keeping the meeting interface quiet and useful:

- The meeting room centers participants first, with metadata kept compact.
- Waiting states help solo users share the room code without clutter.
- Participant tiles show the sender's mic and camera status. Initials replace the camera feed when video is off, without hiding a screen share.
- The control dock keeps mic, camera, share, chat, participants, and leave actions close at hand.
- The dashboard keeps start, join, and rejoin actions together. The account menu opens profile settings; a lobby nickname applies only to the current call.
- Chat and Notes share one panel. Notes stay in the active room unless a signed-in participant explicitly saves a personal copy to **History > Saved recaps**. Saving again updates that copy without recording or transcribing the meeting.

### How a call works

```mermaid
flowchart LR
    A["Guest A"] <-->|"Signaling, roster, chat"| S["Socket.IO server"]
    B["Guest B"] <-->|"Signaling, roster, chat"| S
    A <-->|"Direct WebRTC media"| B
    A <-->|"Relayed media when needed"| T["TURN server"]
    T <--> B
    A -->|"Account and history requests"| API["Express API"]
    API --> DB["MongoDB"]
```

Each guest meeting starts with a random room ID. The invite and room code resolve to the same room, including when a link carries tracking parameters. Membership comes from the signaling server, so guests can participate in chat with their devices disabled. Signaling is limited to room members. The server retains up to 100 chat messages per active room in memory and discards them when the last guest leaves.

Media uses a peer connection per participant pair. This design suits small meetings. Room state currently lives in one signaling process. A server restart ends the in-memory room history.

## Tech Stack

### Frontend

- React 18
- React Router
- CSS Modules
- Material UI icons
- Socket.IO Client
- Native WebRTC APIs

### Backend

- Node.js
- Express
- Socket.IO
- MongoDB with Mongoose
- bcrypt for password hashing
- dotenv for environment configuration

## Project Structure

```text
.
├── backend/
│   ├── src/
│   │   ├── app.js
│   │   ├── controllers/
│   │   ├── models/
│   │   └── routes/
│   └── package.json
├── frontend/
│   ├── screenshots/
│   ├── src/
│   │   ├── pages/
│   │   ├── styles/
│   │   └── environment.js
│   └── package.json
└── README.md
```

## Getting Started

### Prerequisites

- Node.js 22 (used in CI)
- npm
- MongoDB, either local or hosted with MongoDB Atlas

### Backend Setup

```bash
cd backend
npm install
```

Create `backend/.env`:

```env
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>/<database>?retryWrites=true&w=majority
PORT=8000
```

Start the backend:

```bash
npm run dev
```

The backend runs on `http://localhost:8000` by default.

### Frontend Setup

```bash
cd frontend
npm install
```

The frontend defaults to `http://localhost:8000`. Set `REACT_APP_SERVER_URL` before building for a hosted backend. Camera and microphone access require HTTPS or localhost.

Start the frontend:

```bash
npm start
```

The frontend runs on `http://localhost:3000`.

### Deployment notes

Deploy the frontend and backend together. Configure the frontend host to serve `index.html` for direct room and profile links. Sign in again after upgrading from the older token format; new sessions expire after seven days and logout revokes the current session.

For calls across restrictive networks, configure `TURN_URLS` (comma-separated TURN endpoints) and `TURN_SECRET` on the backend. The signaling server issues short-lived relay credentials. Without TURN, calls require a working direct media path.

## Available Scripts

### Frontend

```bash
npm start
npm run build
npm test
```

### Backend

```bash
npm run dev
npm start
npm test
npm run preview
```

For a full local preview, build the frontend first, then run `npm run preview` in `backend` and open [the local preview](http://127.0.0.1:8000/). It uses the database configured in `backend/.env`.

## API Overview

User routes are available under `/api/v1/users`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/login` | Authenticate a user and return a token |
| `POST` | `/register` | Create a new user account |
| `POST` | `/add_to_activity` | Save a meeting to user history |
| `GET` | `/get_all_activity` | Fetch meeting history |
| `GET` | `/profile` | Read the signed-in name and username |
| `PATCH` | `/profile` | Update the signed-in display name |
| `GET` | `/recaps` | Read personal saved recaps |
| `POST` | `/logout` | Revoke the current session |

All routes except login and registration require `Authorization: Bearer <token>`. Passwords are hashed with bcrypt, and only the digest of a session token is stored.

## Socket Events

| Event | Purpose |
| --- | --- |
| `join-call` | Join a room and announce the participant |
| `user-joined` | Notify room clients about participant membership |
| `user-left` | Notify clients when a participant leaves |
| `signal` | Exchange WebRTC SDP and ICE messages |
| `chat-message` | Send and receive in-room chat messages |
| `ice-config` | Provide ICE server settings to a joining participant |
| `media-change`, `room-media`, `participant-media` | Keep mic, camera, and presentation status in sync |
| `notes-change`, `notes-board` | Update and synchronize the room's shared notes |
| `notes-save` | Save a personal snapshot of the current board |

## Build Verification

The frontend production build can be verified with:

```bash
cd frontend
npm run build
```

Run `npm test` in `backend` for the account and recap checks. In `frontend`, run `npm test -- --watchAll=false --runInBand` for the React tests.

For the browser suite, set `REACT_APP_SERVER_URL` to `http://127.0.0.1:8000` before building the frontend. Stop any local server on port 8000, then run from `frontend`:

```bash
npx playwright install chromium
npx playwright test
```

The suite starts an isolated signaling server and uses simulated media; it does not need a MongoDB account. GitHub Actions runs these checks on pushes and pull requests. The relay-only test runs when `TURN_URLS` and `TURN_SECRET` are exported. Before a public release, also check a real call between Wi-Fi and cellular devices.

## License

This project is released under the ISC License.

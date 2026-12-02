import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import io from "socket.io-client";
import VideocamIcon from '@mui/icons-material/Videocam';
import VideocamOffIcon from '@mui/icons-material/VideocamOff'
import styles from "../styles/videoComponent.module.css";
import CallEndIcon from '@mui/icons-material/CallEnd'
import MicIcon from '@mui/icons-material/Mic'
import MicOffIcon from '@mui/icons-material/MicOff'
import ScreenShareIcon from '@mui/icons-material/ScreenShare';
import StopScreenShareIcon from '@mui/icons-material/StopScreenShare'
import ChatIcon from '@mui/icons-material/Chat'
import GroupsIcon from '@mui/icons-material/Groups'
import server from '../environment';
import { useParams } from 'react-router-dom';
import { roomPath } from '../utils/rooms';
import MicLevel from '../components/MicLevel';
import MeetingNotes, { WorkspaceHeader } from '../components/MeetingNotes';
import { CameraPlaceholder, MediaBadges } from '../components/ParticipantMedia';
import { AuthContext } from '../contexts/AuthContext';

const server_url = server;

const peerConfigConnections = {
    iceServers: [
        { urls: "stun:stun.l.google.com:19302" }
    ]
}

export default function VideoMeetComponent() {
    const socketRef = useRef();
    const socketIdRef = useRef();
    const localVideoref = useRef();
    const cameraStreamRef = useRef(null);
    const screenStreamRef = useRef(null);
    const localStreamRef = useRef(null);
    const connectionsRef = useRef({});
    const videoRef = useRef([]);
    const videoEnabledRef = useRef(true);
    const socketConnectingRef = useRef(false);
    const peerSendersRef = useRef({});
    const restoringCameraRef = useRef(false);
    const participantNamesRef = useRef({});
    const pendingSignalsRef = useRef({});
    const pendingIceCandidatesRef = useRef({});

    const [videoAvailable, setVideoAvailable] = useState(true);
    const [audioAvailable, setAudioAvailable] = useState(true);
    const [video, setVideo] = useState(true);
    const [audio, setAudio] = useState(true);
    const [screen, setScreen] = useState(false);
    const [showModal, setModal] = useState(false);
    const [workspaceView, setWorkspaceView] = useState('Chat');
    const [board, setBoard] = useState(null);
    const chatTrigger = useRef(null);
    const [screenAvailable, setScreenAvailable] = useState(false);
    const [messages, setMessages] = useState([])
    const [message, setMessage] = useState("");
    const [newMessages, setNewMessages] = useState(0);
    const [askForUsername, setAskForUsername] = useState(true);
    const [username, setUsername] = useState("");
    const { getProfile } = useContext(AuthContext);
    const nameTouched = useRef(false);
    useEffect(() => {
        if (!askForUsername || !localStorage.getItem('token')) return;
        let active = true;
        getProfile().then(account => {
            if (active && !nameTouched.current) setUsername(account.name);
        }).catch(() => {});
        return () => { active = false; };
    }, [askForUsername, getProfile]);
    const [videos, setVideos] = useState([])
    const { url: roomCode } = useParams();
    const [copyStatus, setCopyStatus] = useState("");
    const [roster, setRoster] = useState({});
    const [showRoster, setShowRoster] = useState(false);
    const [connectionStatus, setConnectionStatus] = useState("Connecting");
    const [devicesReady, setDevicesReady] = useState(false);
    const [peerMedia, setPeerMedia] = useState({});
    const media = useMemo(() => ({ audio: devicesReady && audio, video: devicesReady && video, screen }),
        [devicesReady, audio, video, screen]);
    const currentMedia = useRef(media);
    useEffect(() => {
        currentMedia.current = media;
        if (socketRef.current?.connected) socketRef.current.emit('media-change', media);
    }, [media]);
    const iceConfig = useRef(peerConfigConnections);
    const permissionRequest = useRef(null);

    const setLocalPreview = useCallback((stream) => {
        localStreamRef.current = stream;
        if (localVideoref.current && localVideoref.current.srcObject !== stream) {
            localVideoref.current.srcObject = stream;
        }
    }, [])

    const attachLocalVideoRef = useCallback((videoElement) => {
        localVideoref.current = videoElement;

        if (videoElement && localStreamRef.current && videoElement.srcObject !== localStreamRef.current) {
            videoElement.srcObject = localStreamRef.current;
        }

    }, [])

    const ensureLocalPreviewAttached = useCallback((transitionName) => {
        const videoElement = localVideoref.current;
        const localStream = localStreamRef.current;

        if (!videoElement || !localStream) return;

        if (videoElement.srcObject !== localStream) {
            videoElement.srcObject = localStream;
        }

        if (process.env.NODE_ENV !== "production") {
            console.debug("local preview validation", {
                transition: transitionName,
                hasLocalStream: Boolean(localStream),
                hasVideoRef: Boolean(videoElement),
                srcObjectIsNull: videoElement.srcObject === null,
                srcObjectMatchesLocalStream: videoElement.srcObject === localStream,
            });
        }
    }, [])

    const stopStream = useCallback((stream) => {
        if (!stream) return;
        stream.getTracks().forEach((track) => track.stop());
    }, [])

    const logDiagnostics = useCallback((label) => {
        if (process.env.NODE_ENV === "production") return;

        const localTracks = localStreamRef.current?.getTracks().map((track) => ({
            kind: track.kind,
            enabled: track.enabled,
            readyState: track.readyState,
        })) || [];

        const peerSenders = Object.fromEntries(
            Object.entries(peerSendersRef.current).map(([socketId, senders]) => [
                socketId,
                Object.fromEntries(
                    Object.entries(senders).map(([kind, sender]) => [
                        kind,
                        {
                            enabled: sender.track?.enabled,
                            readyState: sender.track?.readyState,
                        },
                    ])
                ),
            ])
        );

        console.debug("[NexusMeet VideoMeet]", label, {
            socketId: socketIdRef.current,
            socketConnected: socketRef.current?.connected || false,
            peerCount: Object.keys(connectionsRef.current).length,
            localTracks,
            peerSenders,
        });
    }, [])

    const stopScreenStream = useCallback(() => {
        const screenStream = screenStreamRef.current;
        if (!screenStream) return;

        screenStream.getVideoTracks().forEach((track) => {
            track.onended = null;
        });
        stopStream(screenStream);
        screenStreamRef.current = null;
    }, [stopStream])

    const cleanupSocket = useCallback(() => {
        const socket = socketRef.current;
        if (!socket) return;

        socket.off('ice-config');
        socket.off('signal');
        socket.off('chat-message');
        socket.off('connect');
        socket.off('connect_error');
        socket.off('disconnect');
        socket.off('user-left');
        socket.off('user-joined');
        socket.off('room-media');
        socket.off('participant-media');
        socket.disconnect();
        socketRef.current = null;
        socketConnectingRef.current = false;
    }, [])

    const buildLocalStream = useCallback((videoTrackOverride) => {
        const cameraStream = cameraStreamRef.current;
        if (!cameraStream && !videoTrackOverride) return null;

        const videoTrack = videoTrackOverride || cameraStream?.getVideoTracks()[0];
        const audioTracks = cameraStream?.getAudioTracks() || [];
        const tracks = [
            ...(videoTrack ? [videoTrack] : []),
            ...audioTracks,
        ];

        const nextStream = new MediaStream(tracks);
        setLocalPreview(nextStream);
        return nextStream;
    }, [setLocalPreview])

    const replacePeerTrack = useCallback((kind, track) => {
        Object.entries(connectionsRef.current).forEach(([socketListId, connection]) => {
            const trackedSenders = peerSendersRef.current[socketListId] || {};
            let sender = trackedSenders[kind];

            if (!sender || !connection.getSenders?.().includes(sender)) {
                sender = connection.getSenders?.().find((candidate) => candidate.track?.kind === kind);
            }

            if (sender) {
                peerSendersRef.current[socketListId] = {
                    ...trackedSenders,
                    [kind]: sender,
                };
                sender.replaceTrack(track).catch((error) => console.log(error));
            } else if (track && localStreamRef.current) {
                peerSendersRef.current[socketListId] = {
                    ...trackedSenders,
                    [kind]: connection.addTrack(track, localStreamRef.current),
                };
            }
        });
        logDiagnostics(`replace-${kind}-track`);
    }, [logDiagnostics])

    const applyTrackEnabled = useCallback((kind, enabled) => {
        cameraStreamRef.current?.getTracks()
            .filter((track) => track.kind === kind)
            .forEach((track) => {
                track.enabled = enabled;
            });
    }, [])

    const getPermissions = useCallback(async signal => {
        setScreenAvailable(Boolean(navigator.mediaDevices?.getDisplayMedia));
        const tracks = [];
        // A permission prompt can resolve after the lobby has unmounted.
        const acquire = async constraints => {
            if (signal.aborted) return;
            const stream = await navigator.mediaDevices.getUserMedia(constraints);
            if (signal.aborted) stopStream(stream);
            else tracks.push(...stream.getTracks());
        };
        const stopPending = () => tracks.forEach(track => track.stop());
        signal.addEventListener("abort", stopPending);
        try {
            try { await acquire({ video: true, audio: true }); }
            catch {
                try { await acquire({ video: true }); } catch { /* Optional camera */ }
                try { await acquire({ audio: true }); } catch { /* Optional microphone */ }
            }
            if (signal.aborted) return;
            const stream = new MediaStream(tracks);
            cameraStreamRef.current = stream;
            const hasVideo = stream.getVideoTracks().length > 0;
            const hasAudio = stream.getAudioTracks().length > 0;
            setVideoAvailable(hasVideo);
            setAudioAvailable(hasAudio);
            setVideo(hasVideo);
            videoEnabledRef.current = hasVideo;
            setAudio(hasAudio);
            buildLocalStream();
            setDevicesReady(true);
        } finally {
            signal.removeEventListener("abort", stopPending);
        }
    }, [buildLocalStream, stopStream])

    useEffect(() => {
        const controller = new AbortController();
        permissionRequest.current = controller;
        getPermissions(controller.signal);

        return () => {
            controller.abort();
            cleanupSocket();
            Object.values(connectionsRef.current).forEach((connection) => connection.close());
            connectionsRef.current = {};
            peerSendersRef.current = {};
            stopStream(cameraStreamRef.current);
            stopScreenStream();
        }
    }, [cleanupSocket, getPermissions, stopScreenStream, stopStream])

    useEffect(() => {
        ensureLocalPreviewAttached(`render-state:${askForUsername ? "lobby" : "meeting"}:${screen ? "screen" : "camera"}:${video ? "video-on" : "video-off"}`);
    }, [askForUsername, ensureLocalPreviewAttached, screen, video])

    const renegotiatePeer = useCallback((socketListId) => {
        const connection = connectionsRef.current[socketListId];
        if (!connection) return;

        for (const kind of ["video", "audio"]) {
            if (!connection.getTransceivers().some(item => item.receiver.track.kind === kind)) {
                connection.addTransceiver(kind, { direction: "recvonly" });
            }
        }
        connection.createOffer().then((description) => {
            connection.setLocalDescription(description)
                .then(() => {
                    socketRef.current?.emit('signal', socketListId, JSON.stringify({ sdp: connection.localDescription }))
                })
                .catch(e => console.log(e))
        }).catch(e => console.log(e))
    }, [])

    const attachLocalStreamToPeer = useCallback((socketListId) => {
        const connection = connectionsRef.current[socketListId];
        const localStream = localStreamRef.current;
        if (!connection || !localStream) return;

        localStream.getTracks().forEach((track) => {
            const trackedSenders = peerSendersRef.current[socketListId] || {};
            const existingSender = trackedSenders[track.kind];

            if (existingSender && connection.getSenders?.().includes(existingSender)) {
                existingSender.replaceTrack(track).catch((error) => console.log(error));
                return;
            }

            peerSendersRef.current[socketListId] = {
                ...trackedSenders,
                [track.kind]: connection.addTrack(track, localStream),
            };
        });
    }, [])

    const handleRemoteStream = useCallback((socketListId, stream) => {
        if (process.env.NODE_ENV !== "production") {
            console.debug("[NexusMeet VideoMeet] handleRemoteStream entered", {
                socketListId,
                hasStream: Boolean(stream),
                trackKinds: stream?.getTracks?.().map((track) => track.kind) || [],
                stream,
            });
        }

        if (!stream) return;

        setVideos(videos => {
            const participantName = participantNamesRef.current[socketListId];
            const existingVideo = videos.find(video => video.socketId === socketListId);
            const videosBySocketId = new Map();

            videos.forEach((video) => {
                if (!videosBySocketId.has(video.socketId)) {
                    videosBySocketId.set(video.socketId, video);
                }
            });

            videosBySocketId.set(socketListId, {
                ...existingVideo,
                socketId: socketListId,
                stream,
                name: participantName || existingVideo?.name,
                autoplay: true,
                playsinline: true,
            });

            const updatedVideos = Array.from(videosBySocketId.values());
            videoRef.current = updatedVideos;
            return updatedVideos;
        });
    }, [])

    const queueSignal = useCallback((fromId, signal) => {
        pendingSignalsRef.current[fromId] = [
            ...(pendingSignalsRef.current[fromId] || []),
            signal,
        ];
    }, [])

    const queueIceCandidate = useCallback((fromId, candidate) => {
        pendingIceCandidatesRef.current[fromId] = [
            ...(pendingIceCandidatesRef.current[fromId] || []),
            candidate,
        ];
    }, [])

    const flushQueuedIceCandidates = useCallback((fromId) => {
        const connection = connectionsRef.current[fromId];
        if (!connection?.remoteDescription) return;

        const queuedCandidates = pendingIceCandidatesRef.current[fromId] || [];
        delete pendingIceCandidatesRef.current[fromId];

        queuedCandidates.forEach((candidate) => {
            connection.addIceCandidate(new RTCIceCandidate(candidate)).catch(e => console.log(e))
        });
    }, [])

    const applySignalToConnection = useCallback((fromId, signal) => {
        const connection = connectionsRef.current[fromId];
        if (!connection) {
            queueSignal(fromId, signal);
            return;
        }

        if (fromId !== socketIdRef.current) {
            if (signal.sdp) {
                connection.setRemoteDescription(new RTCSessionDescription(signal.sdp)).then(() => {
                    flushQueuedIceCandidates(fromId);

                    if (signal.sdp.type === 'offer') {
                        connection.createAnswer().then((description) => {
                            connection.setLocalDescription(description).then(() => {
                                socketRef.current?.emit('signal', fromId, JSON.stringify({ sdp: connection.localDescription }))
                            }).catch(e => console.log(e))
                        }).catch(e => console.log(e))
                    }
                }).catch(e => console.log(e))
            }

            if (signal.ice) {
                if (connection.remoteDescription) {
                    connection.addIceCandidate(new RTCIceCandidate(signal.ice)).catch(e => console.log(e))
                } else {
                    queueIceCandidate(fromId, signal.ice);
                }
            }
        }
    }, [flushQueuedIceCandidates, queueIceCandidate, queueSignal])

    const processQueuedSignals = useCallback((socketListId) => {
        const queuedSignals = pendingSignalsRef.current[socketListId] || [];
        delete pendingSignalsRef.current[socketListId];

        queuedSignals.forEach((signal) => {
            applySignalToConnection(socketListId, signal);
        });
    }, [applySignalToConnection])

    const gotMessageFromServer = useCallback((fromId, message) => {
        const signal = JSON.parse(message)

        applySignalToConnection(fromId, signal);
    }, [applySignalToConnection])

    const addMessage = useCallback((data, sender, socketIdSender) => {
        setMessages((prevMessages) => [
            ...prevMessages,
            { sender: sender, data: data }
        ]);
        if (socketIdSender !== socketIdRef.current) {
            setNewMessages((prevNewMessages) => prevNewMessages + 1);
        }
    }, [])

    const createPeerConnection = useCallback((socketListId) => {
        if (connectionsRef.current[socketListId]) {
            return connectionsRef.current[socketListId];
        }

        const connection = new RTCPeerConnection(iceConfig.current);
        connectionsRef.current[socketListId] = connection;
        peerSendersRef.current[socketListId] = peerSendersRef.current[socketListId] || {};

        connection.onicecandidate = function (event) {
            if (event.candidate != null) {
                socketRef.current?.emit('signal', socketListId, JSON.stringify({ ice: event.candidate }))
            }
        }

        connection.ontrack = (event) => {
            if (process.env.NODE_ENV !== "production") {
                console.debug("[NexusMeet VideoMeet] ontrack fired", {
                    socketListId,
                    trackKind: event.track?.kind,
                    streamsLength: event.streams.length,
                    firstStream: event.streams[0],
                });

                if (event.streams.length === 0) {
                    console.debug("[NexusMeet VideoMeet] ontrack fired without streams", {
                        socketListId,
                        trackKind: event.track?.kind,
                    });
                }
            }

            handleRemoteStream(socketListId, event.streams[0]);
        };

        connection.onaddstream = (event) => {
            handleRemoteStream(socketListId, event.stream);
        };

        attachLocalStreamToPeer(socketListId);
        processQueuedSignals(socketListId);
        logDiagnostics("peer-created");
        return connection;
    }, [attachLocalStreamToPeer, handleRemoteStream, logDiagnostics, processQueuedSignals])

    const connectToSocketServer = useCallback(() => {
        if (socketRef.current?.connected || socketConnectingRef.current) return;

        socketConnectingRef.current = true;
        const socket = io.connect(server_url, { secure: false })
        socketRef.current = socket;

        socket.on("ice-config", iceServers => { iceConfig.current = { iceServers }; });
        socket.on('signal', gotMessageFromServer)
        socket.on('chat-message', addMessage)
        socket.on('notes-board', setBoard);
        socket.on('room-media', setPeerMedia);
        socket.on('participant-media', (id, state) => setPeerMedia(current => ({ ...current, [id]: state })));

        socket.on('connect', () => {
            socketConnectingRef.current = false;
            socketIdRef.current = socket.id
            socket.emit('join-call', {
                roomId: roomCode,
                media: currentMedia.current,
                username: username.trim() || "Guest",
            })
            logDiagnostics("socket-connected");
        })

        socket.on('connect_error', (error) => {
            setConnectionStatus('Reconnecting');
            socketConnectingRef.current = false;
            if (process.env.NODE_ENV !== "production") {
                console.log(error);
            }
        })

        socket.on('disconnect', () => {
            setConnectionStatus("Reconnecting");
            setMessages([]);
            setBoard(null);
            setNewMessages(0);
            setRoster({});
            setPeerMedia({});
            setVideos([]);
            videoRef.current = [];
            Object.values(connectionsRef.current).forEach(peer => peer.close());
            connectionsRef.current = {};
            peerSendersRef.current = {};
            pendingSignalsRef.current = {};
            pendingIceCandidatesRef.current = {};
            socketConnectingRef.current = false;
        })

        socket.on('user-left', (id) => {
            setPeerMedia(current => {
                const next = { ...current };
                delete next[id];
                return next;
            });
            connectionsRef.current[id]?.close();
            delete connectionsRef.current[id];
            delete peerSendersRef.current[id];
            delete participantNamesRef.current[id];
            setRoster({ ...participantNamesRef.current });

            setVideos((videos) => {
                const updatedVideos = videos.filter((video) => video.socketId !== id);
                videoRef.current = updatedVideos;
                return updatedVideos;
            })
            logDiagnostics("user-left");
        })

        socket.on('user-joined', (id, clients, participantsBySocketId = {}) => {
            participantNamesRef.current = participantsBySocketId;
            setRoster(participantsBySocketId);
            setConnectionStatus("Connected");

            setVideos((videos) => {
                const updatedVideos = videos.map((video) => ({
                    ...video,
                    name: participantNamesRef.current[video.socketId] || video.name,
                }));
                videoRef.current = updatedVideos;
                return updatedVideos;
            });

            if (process.env.NODE_ENV !== "production") {
                console.debug("[NexusMeet VideoMeet] user-joined payload", {
                    id,
                    clients,
                    participantsBySocketId,
                    videosLength: videoRef.current.length,
                    participantCount: videoRef.current.length + 1,
                });
            }

            clients.forEach((socketListId) => {
                if (process.env.NODE_ENV !== "production") {
                    console.debug("[NexusMeet VideoMeet] peer creation check", {
                        localSocketId: socketIdRef.current,
                        socketId: socket.id,
                        targetSocketId: socketListId,
                        roomParticipantCount: clients.length,
                    });
                }

                if (socketListId === socket.id || socketListId === socketIdRef.current) {
                    if (process.env.NODE_ENV !== "production") {
                        console.warn("[NexusMeet VideoMeet] skipped self peer creation", {
                            localSocketId: socketIdRef.current,
                            socketId: socket.id,
                            targetSocketId: socketListId,
                            roomParticipantCount: clients.length,
                        });
                    }
                    return;
                }
                createPeerConnection(socketListId);
            })

            if (id === socketIdRef.current) {
                Object.keys(connectionsRef.current).forEach((socketListId) => {
                    renegotiatePeer(socketListId);
                })
            }
        })
    }, [addMessage, createPeerConnection, gotMessageFromServer, logDiagnostics, renegotiatePeer, roomCode, username])

    const getMedia = useCallback(() => {
        buildLocalStream();
        applyTrackEnabled('video', video);
        applyTrackEnabled('audio', audio);
        connectToSocketServer();
    }, [applyTrackEnabled, audio, buildLocalStream, connectToSocketServer, video])

    const handleVideo = useCallback(() => {
        if (!videoAvailable) return;

        setVideo((currentVideo) => {
            const nextVideo = !currentVideo;
            videoEnabledRef.current = nextVideo;
            applyTrackEnabled('video', nextVideo);
            return nextVideo;
        });
    }, [applyTrackEnabled, videoAvailable])

    const handleAudio = useCallback(() => {
        if (!audioAvailable) return;

        setAudio((currentAudio) => {
            const nextAudio = !currentAudio;
            applyTrackEnabled('audio', nextAudio);
            return nextAudio;
        });
    }, [applyTrackEnabled, audioAvailable])

    const restoreCameraAfterScreenShare = useCallback(() => {
        if (restoringCameraRef.current) return;

        restoringCameraRef.current = true;
        try {
            const cameraTrack = cameraStreamRef.current?.getVideoTracks()[0];
            if (!cameraTrack) {
                setLocalPreview(cameraStreamRef.current);
                replacePeerTrack('video', null);
                return;
            }

            cameraTrack.enabled = videoEnabledRef.current;
            buildLocalStream(cameraTrack);
            replacePeerTrack('video', cameraTrack);
            logDiagnostics("camera-restored");
        } finally {
            restoringCameraRef.current = false;
        }
    }, [buildLocalStream, logDiagnostics, replacePeerTrack, setLocalPreview])

    const handleScreen = useCallback(async () => {
        if (!screenAvailable) return;

        if (screen) {
            stopScreenStream();
            setScreen(false);
            restoreCameraAfterScreenShare();
            logDiagnostics("screen-share-stopped");
            return;
        }

        try {
            stopScreenStream();
            const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
            const screenTrack = displayStream.getVideoTracks()[0];
            screenStreamRef.current = displayStream;

            screenTrack.onended = () => {
                screenTrack.onended = null;
                screenStreamRef.current = null;
                setScreen(false);
                restoreCameraAfterScreenShare();
                logDiagnostics("screen-share-ended");
            };

            setScreen(true);
            buildLocalStream(screenTrack);
            replacePeerTrack('video', screenTrack);
            logDiagnostics("screen-share-started");
        } catch (error) {
            console.log(error);
        }
    }, [buildLocalStream, logDiagnostics, replacePeerTrack, restoreCameraAfterScreenShare, screen, screenAvailable, stopScreenStream])

    const handleEndCall = useCallback(() => {
        stopStream(cameraStreamRef.current);
        stopScreenStream();
        cleanupSocket();
        Object.values(connectionsRef.current).forEach((connection) => connection.close());
        connectionsRef.current = {};
        peerSendersRef.current = {};
        logDiagnostics("call-ended");
        window.location.replace(localStorage.getItem("token") ? "/home" : "/");
    }, [cleanupSocket, logDiagnostics, stopScreenStream, stopStream])

    const openChat = useCallback(() => {
        setWorkspaceView('Chat');
        setShowRoster(false);
        setModal(true);
        setNewMessages(0);
    }, [])

    const closeChat = useCallback(() => {
        setModal(false);
        chatTrigger.current?.focus();
    }, [])

    useEffect(() => {
        if (!showModal) return;
        const closeOnEscape = e => { if (e.key === 'Escape') closeChat(); };
        window.addEventListener('keydown', closeOnEscape);
        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [showModal, closeChat]);

    const copyInvite = async link => {
        const value = link ? window.location.origin + roomPath(roomCode) : roomCode;
        try {
            await navigator.clipboard.writeText(value);
            setCopyStatus(link ? "Invite link copied" : "Room code copied");
        } catch {
            setCopyStatus("Copy manually: " + value);
        }
    };

    const handleMessage = useCallback((e) => {
        setMessage(e.target.value);
    }, [])

    const sendMessage = useCallback(() => {
        const trimmedMessage = message.trim();
        if (!trimmedMessage || !socketRef.current?.connected) return;

        socketRef.current?.emit('chat-message', trimmedMessage, username)
        setMessage("");
    }, [message, username])

    const connect = useCallback(() => {
        if (!devicesReady) {
            permissionRequest.current?.abort();
            setVideo(false);
            setAudio(false);
            setVideoAvailable(false);
            setAudioAvailable(false);
        }
        setAskForUsername(false);
        getMedia();
    }, [devicesReady, getMedia])

    const remoteMembers = Object.entries(roster).filter(([id]) => id !== socketIdRef.current);
    const participantCount = remoteMembers.length + 1;
    const gridSize = participantCount > 4 ? "many" : `${participantCount}`;
    const isWaitingForOthers = remoteMembers.length === 0;
    const participantLabel = useMemo(() => (
        `${participantCount} participant${participantCount === 1 ? "" : "s"}`
    ), [participantCount])

    useEffect(() => {
        if (process.env.NODE_ENV !== "production") {
            console.debug("[NexusMeet VideoMeet] participant count", {
                videosLength: videos.length,
                participantCount,
            });
        }
    }, [participantCount, videos.length])

    return (
        <main className={styles.meetingPage}>
            {askForUsername === true ?
                <section className={styles.lobby} aria-labelledby="lobby-title">
                    <div className={styles.lobbyPanel}>
                        <div className={styles.lobbyCopy}>
                            <span className={styles.lobbyKicker}>Lobby</span>
                            <h1 id="lobby-title">Set your name before joining.</h1>
                            <p>Check your preview, enter a display name, and step into the room when you are ready.</p>
                        </div>

                        <label className={styles.lobbyField} htmlFor="display-name">
                            <span>Display name</span>
                            <input
                                id="display-name"
                                value={username}
                                maxLength={80}
                                onChange={e => { nameTouched.current = true; setUsername(e.target.value); }}
                                placeholder="Your name"
                            />
                        </label>

                        <div className={styles.deviceChecks}>
                            <button type="button" disabled={!devicesReady || !audioAvailable} aria-pressed={audio} onClick={handleAudio}>{audio && devicesReady ? "Mute microphone" : "Enable microphone"}</button>
                            <button type="button" disabled={!devicesReady || !videoAvailable} aria-pressed={video} onClick={handleVideo}>{video && devicesReady ? "Turn camera off" : "Turn camera on"}</button>
                            {devicesReady && audioAvailable && <MicLevel stream={cameraStreamRef.current} enabled={audio} />}
                            {devicesReady && !videoAvailable && <span>Camera unavailable. You can join without video.</span>}
                        </div>
                        <button className={styles.primaryAction} onClick={connect} type="button">
                            {devicesReady ? 'Connect' : 'Join without devices'}
                        </button>
                    </div>

                    <div className={styles.lobbyPreview}>
                        <video ref={attachLocalVideoRef} autoPlay muted playsInline></video>
                        {devicesReady && !video && <CameraPlaceholder name={username || 'You'} />}
                        <div className={styles.tileOverlay}>
                            <span>{username || "Preview"}</span>
                            <span>Local camera</span>
                        </div>
                    </div>
                </section> :

                <section className={styles.meetVideoContainer} data-chat-open={showModal || showRoster}>
                    <div className={styles.meetingContent}>
                        <div className={styles.meetingTopBar}>
                            <div className={styles.meetingHeaderCluster}>
                                <div className={styles.meetingTitleRow}>
                                    <h1>NexusMeet Room</h1>
                                    <div className={styles.roomMeta}>
                                        <span role="status" className={connectionStatus === "Connected" ? styles.liveBadge : styles.metaChip}>{connectionStatus}</span>
                                        <span className={styles.metaChip}>{participantLabel}</span>
                                        <span className={styles.metaChip}>Room {roomCode}</span>
                                        {screen ? <span className={`${styles.metaChip} ${styles.metaChipActive}`}>Presenting</span> : null}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className={`${styles.videoGrid} ${styles[`videoGrid${gridSize}`]} ${isWaitingForOthers ? styles.videoGridWaiting : ""}`}>
                            <article className={`${styles.videoTile} ${styles.activeTile}`}>
                                <video className={styles.tileVideo} ref={attachLocalVideoRef} autoPlay muted playsInline></video>
                                {!media.video && !media.screen && <CameraPlaceholder name={username || 'You'} />}
                                <div className={styles.tileOverlay}>
                                    <div className={styles.tileNameStrip}>
                                        <span className={styles.tileIdentity}>{username || "You"}</span>
                                        <span>{screen ? "Presenting" : "You"}</span>
                                    </div>
                                    <MediaBadges media={media} label="Your media status" />
                                </div>
                            </article>

                            {isWaitingForOthers ? (
                                <div className={styles.waitingPanel} aria-live="polite">
                                    <span>Waiting for teammates</span>
                                    <p>Share this room code with others to start collaborating. Participants will appear here as they join.</p>
                                    <div className={styles.roomCodeCard}>
                                        <span>{roomCode}</span>
                                        <button type="button" onClick={() => copyInvite(false)}>Copy code</button>
                                        <button type="button" onClick={() => copyInvite(true)}>Copy invite link</button>
                                        <small role="status">{copyStatus}</small>
                                    </div>
                                </div>
                            ) : null}

                            {remoteMembers.map(([id, name], index) => {
                                const video = videos.find(item => item.socketId === id) || { socketId: id, name };
                                const status = peerMedia[id];

                                return (
                                    <article className={styles.videoTile} key={video.socketId}>
                                        <video
                                            className={styles.tileVideo}
                                            data-socket={video.socketId}
                                            ref={ref => {
                                                if (ref && video.stream) {
                                                    ref.srcObject = video.stream;
                                                    if (process.env.NODE_ENV !== "production") {
                                                        console.debug("[NexusMeet VideoMeet] remote video srcObject assigned", {
                                                            socketId: video.socketId,
                                                            stream: video.stream,
                                                            srcObject: ref.srcObject,
                                                        });
                                                    }
                                                }
                                            }}
                                            autoPlay
                                            playsInline
                                        >
                                        </video>
                                        {status && !status.video && !status.screen && <CameraPlaceholder name={name} />}
                                        <div className={styles.tileOverlay}>
                                            <div className={styles.tileNameStrip}>
                                                <span className={styles.tileIdentity}>{video.name || `Participant ${index + 1}`}</span>
                                                <span>Participant</span>
                                            </div>
                                            <MediaBadges media={status} label="Participant media status" />
                                        </div>
                                    </article>
                                )
                            })}
                        </div>

                        <div className={styles.buttonContainers} aria-label="Meeting controls">
                                <button className={styles.controlButton} onClick={handleAudio} type="button" aria-pressed={audio === true} aria-label={audio === true ? "Mute microphone" : "Unmute microphone"}>
                                    {audio === true ? <MicIcon /> : <MicOffIcon />}
                                    <span>Mic</span>
                                </button>

                                <button className={styles.controlButton} onClick={handleVideo} type="button" aria-pressed={video === true} aria-label={video === true ? "Turn camera off" : "Turn camera on"}>
                                    {(video === true) ? <VideocamIcon /> : <VideocamOffIcon />}
                                    <span>Camera</span>
                                </button>

                            {screenAvailable === true ?
                                <button className={`${styles.controlButton} ${screen === true ? styles.controlButtonActive : ""}`} onClick={handleScreen} type="button" aria-pressed={screen === true} aria-label={screen === true ? "Stop screen sharing" : "Share screen"}>
                                    {screen === true ? <StopScreenShareIcon /> : <ScreenShareIcon />}
                                    <span>Share</span>
                                </button> : null}

                            <button ref={chatTrigger} className={styles.controlButton} onClick={openChat} type="button" aria-label="Open chat" title="Chat and shared notes" aria-expanded={showModal}>
                                <ChatIcon />
                                <span>Chat &amp; notes</span>
                                {newMessages > 0 ? <strong>{newMessages}</strong> : null}
                            </button>

                            <button className={styles.controlButton} type="button" aria-label="Participants" aria-expanded={showRoster} onClick={() => { setModal(false); setShowRoster(!showRoster); }}>
                                <GroupsIcon />
                                <span>{participantCount}</span>
                            </button>

                            <button className={`${styles.controlButton} ${styles.leaveButton}`} onClick={handleEndCall} type="button" aria-label="Leave meeting">
                                <CallEndIcon />
                                <span>Leave</span>
                            </button>
                        </div>

                    {showRoster && !showModal && <aside className={styles.chatRoom} aria-label="Participants">
                        <div className={styles.chatHeader}><h2>Participants</h2><button className={styles.panelButton} onClick={() => setShowRoster(false)}>Close</button></div>
                        <ul className={styles.memberList}>
                            <li><span>{username || "Guest"} (you)</span><MediaBadges media={media} label="Your controls" /></li>
                            {remoteMembers.map(([id, name]) => <li key={id}><span>{name}</span><MediaBadges media={peerMedia[id]} label={name + ' controls'} /></li>)}
                        </ul>
                        <div className={styles.roomCodeCard}>
                            <button type="button" onClick={() => copyInvite(true)}>Copy invite link</button>
                            <small role="status">{copyStatus}</small>
                        </div>
                    </aside>}
                    <MeetingNotes visible={showModal && workspaceView === 'Notes'} board={board} socket={socketRef.current}
                        onView={setWorkspaceView} onClose={closeChat} />
                    {showModal && workspaceView === 'Chat' ? <aside className={styles.chatRoom} aria-label="Meeting chat">
                        <div className={styles.chatContainer}>
                            <WorkspaceHeader view="Chat" onView={setWorkspaceView} onClose={closeChat} />

                            <div className={styles.chattingDisplay}>
                                {messages.length !== 0 ? messages.map((item, index) => (
                                    <div className={`${styles.messageItem} ${item.sender === username ? styles.messageItemOwn : ""}`} key={index}>
                                        <p>{item.sender}</p>
                                        <span>{item.data}</span>
                                    </div>
                                )) : <p className={styles.emptyChat}>No messages yet. Start with a short note when the room is ready.</p>}
                            </div>

                            <div className={styles.chattingArea}>
                                <label className={styles.chatInputLabel} htmlFor="meeting-chat">Message</label>
                                <input
                                    id="meeting-chat"
                                    maxLength={4000}
                                    value={message}
                                    onChange={handleMessage}
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter") {
                                            sendMessage();
                                        }
                                    }}
                                    placeholder="Write a message"
                                />
                                <button className={styles.sendButton} type="button" onClick={sendMessage}>Send</button>
                            </div>
                        </div>
                    </aside> : null}
                    </div>
                </section>
            }
        </main>
    )
}

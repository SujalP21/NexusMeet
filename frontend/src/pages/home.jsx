import React, { useContext, useEffect, useMemo, useState } from 'react'
import withAuth from '../utils/withAuth'
import { newRoom, parseRoom, roomPath } from '../utils/rooms'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import RestoreIcon from '@mui/icons-material/Restore';
import VideocamIcon from '@mui/icons-material/Videocam';
import { AuthContext } from '../contexts/AuthContext';
import { BrandMark, ButtonLink, Field } from '../components/ui/Primitives';
import styles from '../styles/homeDashboard.module.css';
import AccountMenu from '../components/AccountMenu';

function HomeComponent() {
    const navigate = useNavigate();
    const location = useLocation();
    const [meetingCode, setMeetingCode] = useState("");
    const [joinError, setJoinError] = useState("");
    const [meetings, setMeetings] = useState([]);
    const [isHistoryLoading, setIsHistoryLoading] = useState(true);
    const [historyError, setHistoryError] = useState("");

    const { addToUserHistory, getHistoryOfUser } = useContext(AuthContext);

    useEffect(() => {
        let isMounted = true;

        const fetchRecentRooms = async () => {
            try {
                setIsHistoryLoading(true);
                const history = await getHistoryOfUser();
                if (!isMounted) return;
                setMeetings(Array.isArray(history) ? history : []);
                setHistoryError("");
            } catch {
                if (!isMounted) return;
                setMeetings([]);
                setHistoryError("Recent rooms are unavailable right now.");
            } finally {
                if (isMounted) {
                    setIsHistoryLoading(false);
                }
            }
        }

        fetchRecentRooms();

        return () => {
            isMounted = false;
        }
    }, [getHistoryOfUser])

    const getMeetingCode = (meeting) => meeting?.meetingCode || meeting?.meeting_code || "";
    const recentRooms = useMemo(() => {
        const seen = new Set();
        return [...meetings].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)).filter(room => {
            const code = getMeetingCode(room);
            if (!code || seen.has(code)) return false;
            seen.add(code);
            return true;
        }).slice(0, 3);
    }, [meetings]);

    const formatDate = (dateString) => {
        if (!dateString) return "Recently joined";

        return new Intl.DateTimeFormat(undefined, {
            month: "short",
            day: "numeric",
        }).format(new Date(dateString));
    }

    const enterRoom = (code) => {
        addToUserHistory(code).catch(() => console.warn('Meeting history could not be saved.'));
        navigate(roomPath(code));
    }

    const handleJoinVideoCall = () => {
        const trimmedCode = parseRoom(meetingCode);
        if (!trimmedCode) {
            setJoinError("Enter a meeting code to continue.");
            return;
        }

        setJoinError("");
        enterRoom(trimmedCode);
    }

    const handleRejoin = (code) => {
        if (!code) return;
        navigate(roomPath(code));
    }

    if (location.hash === '#profile') return <Navigate replace to="/account/profile" />;
    return (
        <main className={styles.page}>
            <div className={`nm-shell ${styles.shell}`}>
                <nav className={styles.nav} aria-label="Dashboard navigation">
                    <BrandMark className={styles.brand} />

                    <div className={styles.navActions}>
                        <Link className={styles.navButton} to="/history">
                            <RestoreIcon fontSize="small" />
                            History
                        </Link>
                        <AccountMenu />
                    </div>
                </nav>

                <header className={styles.intro}>
                    <h1 id="dashboard-title">Meetings</h1>
                    <ButtonLink className={styles.startButton} onClick={() => enterRoom(newRoom())}>
                        <VideocamIcon fontSize="small" />Start a meeting
                    </ButtonLink>
                </header>
                <section className={styles.dashboard} aria-labelledby="dashboard-title">
                    <div className={styles.primaryColumn}>
                        <section className={styles.joinPanel} aria-labelledby="join-title">
                            <div className={styles.joinHeader}>
                                <h2 id="join-title">Join a meeting</h2>
                            </div>

                            <form className={styles.joinForm} onSubmit={e => { e.preventDefault(); handleJoinVideoCall(); }}>
                                <Field
                                    id="meeting-code"
                                    label="Meeting code"
                                    value={meetingCode}
                                    placeholder="team-sync-124"
                                    aria-describedby={joinError ? "meeting-code-error" : "meeting-code-hint"}
                                    aria-invalid={Boolean(joinError)}
                                    onChange={e => { setMeetingCode(e.target.value); setJoinError(''); }}
                                />
                                <ButtonLink className={styles.joinButton} type="submit">Join room</ButtonLink>
                                <p id="meeting-code-hint" className={styles.joinHint}>Use the code or invite link shared with you.</p>
                            </form>

                            {joinError ? <p className={styles.errorMessage} id="meeting-code-error" role="alert">{joinError}</p> : null}
                        </section>

                    </div>

                    <aside className={styles.sideColumn} aria-label="Meeting activity">
                        <section className={styles.recentPanel} aria-labelledby="recent-title">
                            <div className={styles.panelHeader}>
                                <h2 id="recent-title">Recent rooms</h2>
                                <button className={styles.textButton} onClick={() => navigate("/history")} type="button">View all</button>
                            </div>

                            {isHistoryLoading ? (
                                <div className={styles.emptyState} aria-live="polite">
                                    <span>Loading recent rooms</span>
                                    <p>Checking your saved meeting activity.</p>
                                </div>
                            ) : historyError ? (
                                <div className={styles.emptyState} role="alert">
                                    <span>History unavailable</span>
                                    <p>{historyError}</p>
                                </div>
                            ) : recentRooms.length > 0 ? (
                                <div className={styles.roomList}>
                                    {recentRooms.map((meeting, index) => {
                                        const code = getMeetingCode(meeting);
                                        return (
                                            <article className={styles.roomItem} key={meeting._id || `${code}-${index}`}>
                                                <div>
                                                    <span>{code}</span>
                                                    <p>{formatDate(meeting.date)}</p>
                                                </div>
                                                <button onClick={() => handleRejoin(code)} type="button">Rejoin</button>
                                            </article>
                                        )
                                    })}
                                </div>
                            ) : (
                                <div className={styles.emptyState}>
                                    <span>No recent rooms yet</span>
                                </div>
                            )}
                        </section>

                    </aside>
                </section>
            </div>
        </main>
    )
}

export default withAuth(HomeComponent)

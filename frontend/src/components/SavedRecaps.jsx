import React, { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import styles from '../styles/historyPage.module.css';

const groups = [['decision', 'Decisions'], ['next', 'Next steps'], ['note', 'Notes']];

export default function SavedRecaps() {
    const { getMyRecaps } = useContext(AuthContext);
    const [items, setItems] = useState(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let active = true;
        getMyRecaps().then(data => { if (active) setItems(data); })
            .catch(e => { if (active) setError(e.response?.status === 401 ? 'Sign in again to view your recaps.' : 'Could not load your recaps.'); });
        return () => { active = false; };
    }, [attempt, getMyRecaps]);
    if (error) return <div className={styles.statePanel} role="alert">{error}
        <button className={styles.secondaryButton} onClick={() => { setError(''); setAttempt(attempt + 1); }}>Retry</button>
    </div>;
    if (!items) return <p role="status">Loading saved recaps...</p>;
    if (!items.length) return <div className={styles.statePanel}><h2>No saved recaps yet</h2><p>Recaps you save from a room's Notes panel appear here.</p></div>;
    return <section className={styles.activityList} aria-label="My saved recaps">
        {items.map(item => <details key={item._id} className={styles.recap}>
            <summary><strong>{item.roomCode}</strong><span>{new Date(item.savedAt).toLocaleString()} &middot; {item.entries.length} {item.entries.length === 1 ? 'item' : 'items'}</span></summary>
            {groups.map(([kind, label]) => {
                const entries = item.entries.filter(entry => entry.kind === kind);
                return entries.length > 0 && <section key={kind}><h3>{label}</h3><ul>
                    {entries.map(entry => <li key={entry.id}><p>{entry.text}</p><small>{entry.author}</small></li>)}
                </ul></section>;
            })}
        </details>)}
    </section>;
}

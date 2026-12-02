import React, { useEffect, useRef, useState } from 'react';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import CloseIcon from '@mui/icons-material/Close';
import NotesIcon from '@mui/icons-material/Notes';
import styles from '../styles/videoComponent.module.css';

export const noteKinds = { note: 'Note', decision: 'Decision', next: 'Next step' };

export function WorkspaceHeader({ view, onView, onClose }) {
    const active = useRef(null);
    useEffect(() => { active.current?.focus({ preventScroll: true }); }, [view]);
    return <div className={styles.chatHeader}>
        <div className={styles.viewSwitch} role="group" aria-label="Meeting workspace">
            {['Chat', 'Notes'].map(label => <button type="button" key={label}
                ref={view === label ? active : null} aria-pressed={view === label} onClick={() => onView(label)}>{label}</button>)}
        </div>
        <button className={styles.closePanel} type="button" onClick={onClose} aria-label="Close" title="Close">
            <CloseIcon fontSize="small" />
        </button>
    </div>;
}

export default function MeetingNotes({ visible, board, socket, onView, onClose }) {
    const [draft, setDraft] = useState('');
    const [kind, setKind] = useState('note');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [saved, setSaved] = useState(null);
    if (!visible) return null;
    const signedIn = Boolean(localStorage.getItem('token'));
    const current = saved && saved.sessionId === board?.sessionId && saved.revision === board?.revision;
    const ready = socket?.connected && board && !busy;
    const send = (event, payload, done) => {
        if (!ready) return;
        setBusy(true);
        setError('');
        socket.timeout(12000).emit(event, payload, (timeout, result) => {
            setBusy(false);
            if (timeout || !result) setError('No confirmation received. Check the room before retrying.');
            else if (result.error) setError(result.error);
            else done?.(result);
        });
    };
    return <aside className={styles.chatRoom} aria-label="Meeting notes">
        <div className={styles.chatContainer}>
            <WorkspaceHeader view="Notes" onView={onView} onClose={onClose} />
            <div className={styles.chattingDisplay}>
                <div className={styles.notesHeading}><NotesIcon /><h2>Shared notes</h2></div>
                {!board?.entries.length && <p className={styles.emptyChat}>No notes yet. Add the first idea, decision, or next step.</p>}
                {board?.entries.map(entry => <article key={entry.id} className={styles.noteRow} data-kind={entry.kind}>
                    <div className={styles.noteMeta}>
                        <select aria-label={'Type for ' + entry.text} value={entry.kind} disabled={!ready}
                            onChange={e => send('notes-change', { action: 'classify', id: entry.id, kind: e.target.value })}>
                            {Object.entries(noteKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                        </select>
                        <small>{entry.author}</small>
                    </div>
                    <p>{entry.text}</p>
                </article>)}
            </div>
            <form className={styles.noteComposer} onSubmit={e => {
                e.preventDefault();
                if (draft.trim()) send('notes-change', { action: 'add', kind, text: draft.trim() }, () => setDraft(''));
            }}>
                <label className={styles.chatInputLabel} htmlFor="new-note">Shared note</label>
                <textarea id="new-note" rows={2} maxLength={600} value={draft} disabled={busy}
                    placeholder="Write a shared note..." onChange={e => setDraft(e.target.value)} />
                <div className={styles.noteActions}>
                    <select aria-label="New note type" value={kind} onChange={e => setKind(e.target.value)}>
                        {Object.entries(noteKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                    <button type="submit" className={styles.sendButton} disabled={!ready || !draft.trim()}>Add</button>
                </div>
                {signedIn && <button className={styles.saveRecap} type="button" disabled={!ready || !board.entries.length || current}
                    onClick={() => send('notes-save', localStorage.getItem('token'), setSaved)}>
                    <BookmarkBorderIcon fontSize="small" />{current ? 'Saved to my history' : 'Save recap to my history'}
                </button>}
                <small role="status">{error || (signedIn ? '' : 'Guests can contribute. Signed-in participants can save a copy.')}</small>
            </form>
        </div>
    </aside>;
}

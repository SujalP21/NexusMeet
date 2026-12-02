import React, { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { BrandMark, ButtonLink } from '../components/ui/Primitives';
import { initials } from '../components/AccountMenu';
import { AuthContext } from '../contexts/AuthContext';
import withAuth from '../utils/withAuth';
import styles from '../styles/homeDashboard.module.css';

function Profile() {
    const { getProfile, updateProfile } = useContext(AuthContext);
    const [account, setAccount] = useState(null);
    const [draft, setDraft] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    useEffect(() => {
        let active = true;
        if (localStorage.getItem('token')) getProfile().then(data => {
            if (active) { setAccount(data); setDraft(data.name); }
        }).catch(() => { if (active) setError('Could not load your profile.'); });
        return () => { active = false; };
    }, [getProfile, attempt]);
    const dirty = Boolean(account && draft !== account.name);
    const save = async e => {
        e.preventDefault();
        if (!dirty || !draft.trim() || saving) return;
        setSaving(true); setError(''); setNotice('');
        try {
            const updated = await updateProfile(draft.trim());
            setAccount(updated); setDraft(updated.name); setNotice('Changes saved.');
        } catch { setError('Could not save your name. Your changes are still here.'); }
        finally { setSaving(false); }
    };
    return <main className={styles.page}><div className={`nm-shell ${styles.shell}`}>
        <nav className={styles.nav} aria-label="Account navigation">
            <BrandMark as={Link} to="/home" className={styles.brand} />
            <Link className={styles.navButton} to="/home"><ArrowBackIcon fontSize="small" />Dashboard</Link>
        </nav>
        <div className={styles.settings}>
            <span className={styles.kicker}>Account settings</span>
            <h1>Your profile</h1>
            {!account && !error && <p role="status">Loading profile...</p>}
            {account && <>
                <div className={styles.identity}>
                    <span className={styles.profileAvatar} aria-hidden="true">{initials(account.name)}</span>
                    <div><strong>{account.name}</strong><p>@{account.username}</p></div>
                </div>
                <form className={styles.profileForm} onSubmit={save}>
                    <label htmlFor="account-name">Display name</label>
                    <input id="account-name" autoComplete="name" maxLength={80} required value={draft} disabled={saving}
                        aria-describedby="name-hint" onChange={e => { setDraft(e.target.value); setError(''); setNotice(''); }} />
                    <p id="name-hint">Used in the meeting lobby. You can choose a different name for any call.</p>
                    <label htmlFor="account-username">Username <LockOutlinedIcon fontSize="inherit" aria-hidden="true" /></label>
                    <input id="account-username" value={account.username} readOnly aria-describedby="username-hint" />
                    <p id="username-hint">Your sign-in username cannot be changed.</p>
                    <div className={styles.settingsActions}>
                        <ButtonLink type="submit" disabled={saving || !draft.trim() || draft.trim() === account.name}>{saving ? 'Saving...' : 'Save changes'}</ButtonLink>
                        {dirty && <button type="button" disabled={saving} className={styles.secondaryButton}
                            onClick={() => { setDraft(account.name); setError(''); setNotice(''); }}>Discard</button>}
                    </div>
                </form>
            </>}
            {error && <p role="alert">{error}</p>}
            {error && !account && <button className={styles.secondaryButton} onClick={() => { setError(''); setAttempt(attempt + 1); }}>Retry</button>}
            <p role="status">{notice}</p>
        </div>
    </div></main>;
}
export default withAuth(Profile);

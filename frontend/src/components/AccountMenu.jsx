import React, { useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import LogoutIcon from '@mui/icons-material/Logout';
import { AuthContext } from '../contexts/AuthContext';
import styles from '../styles/homeDashboard.module.css';

export function initials(name) {
    const parts = (name || '').trim().split(/\s+/);
    return [parts[0], ...(parts.length > 1 ? parts.slice(-1) : [])].map(p => Array.from(p)[0]).join('').toLocaleUpperCase();
}

export default function AccountMenu() {
    const { getProfile, logout } = useContext(AuthContext);
    const [name, setName] = useState('');
    const [open, setOpen] = useState(false);
    const root = useRef(null);
    const trigger = useRef(null);
    useEffect(() => {
        let active = true;
        if (localStorage.getItem('token')) getProfile().then(data => { if (active) setName(data.name); }).catch(() => {});
        return () => { active = false; };
    }, [getProfile]);
    useEffect(() => {
        if (!open) return;
        const outside = e => { if (!root.current?.contains(e.target)) setOpen(false); };
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [open]);
    return <div className={styles.accountMenu} ref={root}
        onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
        onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); trigger.current.focus(); } }}>
        <button ref={trigger} type="button" className={styles.accountTrigger} aria-controls="account-actions"
            aria-expanded={open} aria-label={name ? 'Account: ' + name : 'Account'} onClick={() => setOpen(!open)}>
            <span className={styles.avatar} aria-hidden="true">{initials(name) || <PersonOutlineIcon fontSize="small" />}</span>
            <span className={styles.accountName}>{name || 'Account'}</span><ExpandMoreIcon fontSize="small" />
        </button>
        <div hidden={!open} id="account-actions" className={styles.accountActions}>
            <Link to="/account/profile"><PersonOutlineIcon fontSize="small" />Edit profile</Link>
            <button type="button" onClick={() => logout().catch(() => {})}><LogoutIcon fontSize="small" />Log out</button>
        </div>
    </div>;
}

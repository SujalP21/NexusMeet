import React from 'react';
import styles from '../styles/videoComponent.module.css';

export function CameraPlaceholder({ name }) {
    const words = (name?.trim() || 'Guest').split(/\s+/);
    const initials = [words[0], ...(words.length > 1 ? words.slice(-1) : [])]
        .map(word => Array.from(word)[0]).join('').toLocaleUpperCase();
    return <div className={styles.cameraPlaceholder} role="img" aria-label={`Camera off for ${name || 'Guest'}`}>
        <span aria-hidden="true">{initials}</span>
    </div>;
}

export function MediaBadges({ media, label }) {
    return <div className={styles.tileStatusRow} aria-label={label}>
        {media ? <>
            <span className={media.audio ? styles.tileStatusOn : styles.tileStatusOff}>{media.audio ? 'Mic on' : 'Mic muted'}</span>
            <span className={media.video ? styles.tileStatusOn : styles.tileStatusOff}>{media.video ? 'Camera on' : 'Camera off'}</span>
            {media.screen && <span className={styles.tileStatusOn}>Presenting</span>}
        </> : <span>Media status unavailable</span>}
    </div>;
}

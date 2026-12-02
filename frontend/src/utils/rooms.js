export function parseRoom(value) {
    let code = value.trim();
    try {
        if (/^https?:\/\//i.test(code)) {
            const url = new URL(code);
            if (url.origin !== window.location.origin) return "";
            code = decodeURIComponent(url.pathname.replace(/^\/|\/$/g, ""));
        }
    } catch { return ""; }
    if (!code || code.length > 128 || /[\\/#?]/.test(code) || [".", "..", "auth", "history", "home"].includes(code.toLowerCase())) return "";
    return code;
}

export const roomPath = code => "/" + encodeURIComponent(code);
export function newRoom() {
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    const bytes = window.crypto.getRandomValues(new Uint8Array(10));
    const code = Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('');
    return code.slice(0, 5) + '-' + code.slice(5);
}

// The player's account and the single channel to the server.
import { SERVER_URL } from './config.js';

export const VERSION = 1;
export const enabled = () => !!SERVER_URL;

const KEY = 'arena-account';
const handlers = new Map();
let socket = null,
    opening = null,
    pingTimer = 0,
    retry = 0,
    wanted = false,
    seq = 0;
export let account = null,
    profile = null;

export function on(type, fn) {
    if (!handlers.has(type)) handlers.set(type, new Set());
    handlers.get(type).add(fn);
    return () => handlers.get(type).delete(fn);
}
function emit(type, data) {
    for (const fn of handlers.get(type) || []) fn(data);
}
const read = () => {
    try {
        return JSON.parse(localStorage.getItem(KEY));
    } catch {
        return null;
    }
};
function keep(a) {
    account = a && { id: a.id, key: a.key };
    try {
        if (account) localStorage.setItem(KEY, JSON.stringify(account));
        else localStorage.removeItem(KEY);
    } catch {
        /* storage is unavailable: the account lasts for this visit */
    }
}
export class ServerError extends Error {
    constructor(code, text) {
        super(text || 'الأونلاين غير متاح الآن');
        this.code = code;
    }
}
export async function api(method, path, body) {
    let res;
    try {
        res = await fetch(SERVER_URL + path, {
            method,
            headers: { 'content-type': 'application/json', ...(account && { authorization: `Bearer ${account.id}.${account.key}` }) },
            body: body && JSON.stringify(body)
        });
    } catch {
        throw new ServerError('offline');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ServerError(data.error, data.text);
    return data;
}
// Creates the account on first connection. Returns the recovery code only when it was just created.
export async function ensureAccount(name) {
    account ||= read();
    if (account) return null;
    const made = await api('POST', '/v1/account', { name });
    keep(made);
    return made.recovery;
}
export async function recover(id, recovery) {
    const made = await api('POST', '/v1/account/recover', { id, recovery });
    keep(made);
    disconnect();
    return made.recovery;
}
export async function reissue() {
    return (await api('POST', '/v1/me/recovery')).recovery;
}
export async function remove() {
    await api('DELETE', '/v1/me', { confirm: 'delete' });
    disconnect();
    keep(null);
}
export const hasAccount = () => !!(account || read());

export function sendServer(t, d = {}) {
    if (socket?.readyState === 1) socket.send(JSON.stringify({ v: VERSION, t, id: ++seq, d }));
}
export function connect() {
    wanted = true;
    if (socket?.readyState === 1) return Promise.resolve(profile);
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
        const ws = new WebSocket(`${SERVER_URL.replace(/^http/, 'ws')}/v1/socket?id=${account.id}`);
        const fail = e => {
            opening = null;
            clearTimeout(limit);
            reject(e);
        };
        const limit = setTimeout(() => {
            ws.close();
            fail(new ServerError('offline'));
        }, 12000);
        ws.onopen = () => ws.send(JSON.stringify({ v: VERSION, t: 'auth', id: ++seq, d: { key: account.key } }));
        ws.onmessage = e => {
            let m;
            try {
                m = JSON.parse(e.data);
            } catch {
                return;
            }
            if (m.t === 'ready') {
                socket = ws;
                profile = m.d;
                opening = null;
                retry = 0;
                clearTimeout(limit);
                clearInterval(pingTimer);
                pingTimer = setInterval(() => ws.readyState === 1 && ws.send('ping'), 25000);
                resolve(profile);
            }
            emit(m.t, m.d);
            if (m.t === 'error' && opening) fail(new ServerError(m.d.code, m.d.text));
        };
        ws.onclose = e => {
            clearInterval(pingTimer);
            if (socket === ws) socket = null;
            if (opening) fail(new ServerError('offline'));
            emit('closed', e.code);
            // 4001: the key was revoked, 4002: the account was deleted
            if (wanted && e.code !== 4001 && e.code !== 4002) setTimeout(() => wanted && connect().catch(() => {}), Math.min(15000, 1000 * 2 ** retry++));
        };
    });
    return opening;
}
export function disconnect() {
    wanted = false;
    socket?.close();
    socket = null;
}
// Waits for the first message of a type (or an error) after running `send`.
export function request(type, run, timeout = 10000) {
    return new Promise((resolve, reject) => {
        const done = (fn, v) => {
            clearTimeout(timer);
            off();
            offError();
            fn(v);
        };
        const off = on(type, d => done(resolve, d));
        const offError = on('error', d => done(reject, new ServerError(d.code, d.text)));
        const timer = setTimeout(() => done(reject, new ServerError('offline')), timeout);
        run();
    });
}

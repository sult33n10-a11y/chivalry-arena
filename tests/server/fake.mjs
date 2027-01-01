// A small in-memory stand-in for the Durable Object runtime, to test the server logic in Node.
import { Player } from '../../server/src/player.js';
import { Room } from '../../server/src/room.js';
import { Queue } from '../../server/src/queue.js';
import { Limit } from '../../server/src/limits.js';
import { VERSION } from '../../server/src/protocol.js';

export class Socket {
    constructor(onSend) {
        this.inbox = [];
        this.att = null;
        this.closed = null;
        this.onSend = onSend;
    }
    send(s) {
        this.inbox.push(JSON.parse(s));
        this.onSend?.(s);
    }
    close(code) {
        this.closed = code;
    }
    serializeAttachment(a) {
        this.att = a;
    }
    deserializeAttachment() {
        return this.att;
    }
    last(t) {
        return [...this.inbox].reverse().find(m => m.t === t)?.d;
    }
}
function context() {
    const map = new Map(),
        sockets = [];
    const ctx = {
        sockets,
        alarm: null,
        storage: {
            get: async k => structuredClone(map.get(k)),
            put: async (k, v) => void map.set(k, structuredClone(v)),
            deleteAll: async () => map.clear(),
            setAlarm: async t => void (ctx.alarm = t)
        },
        getWebSockets: () => sockets.filter(s => s.closed === null)
    };
    return ctx;
}
export function makeEnv(vars = {}) {
    const env = { ...vars };
    const namespace = Class => {
        const all = new Map();
        return {
            all,
            getByName(name) {
                if (!all.has(name)) {
                    const ctx = context();
                    all.set(name, Object.assign(new Class(ctx, env), { testCtx: ctx }));
                }
                return all.get(name);
            }
        };
    };
    env.PLAYERS = namespace(Player);
    env.ROOMS = namespace(Room);
    env.QUEUES = namespace(Queue);
    env.LIMITS = namespace(Limit);
    return env;
}
// opens and authenticates the channel of an account
export async function connect(env, account) {
    const player = env.PLAYERS.getByName(account.id),
        ws = new Socket();
    player.testCtx.sockets.push(ws);
    let n = 0;
    ws.say = (t, d, v = VERSION) => player.webSocketMessage(ws, JSON.stringify({ v, t, id: ++n, d }));
    ws.drop = async () => {
        ws.closed = 1000;
        await player.webSocketClose(ws);
    };
    ws.player = player;
    await ws.say('auth', { key: account.key });
    return ws;
}

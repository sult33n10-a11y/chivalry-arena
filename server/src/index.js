// Cloudflare entry point: thin Durable Object wrappers around the testable classes.
import { DurableObject } from 'cloudflare:workers';
import { handle } from './worker.js';
import { Player } from './player.js';
import { Room } from './room.js';
import { Queue } from './queue.js';
import { Limit } from './limits.js';

export class PlayerDO extends DurableObject {}
export class RoomDO extends DurableObject {}
export class MatchmakerDO extends DurableObject {}
export class LimitDO extends DurableObject {}

// RPC needs prototype methods, not instance properties
function forward(Target, Logic) {
    for (const name of Object.getOwnPropertyNames(Logic.prototype)) {
        if (name === 'constructor' || name === 'fetch') continue;
        Object.defineProperty(Target.prototype, name, {
            value(...args) {
                this.logic ??= new Logic(this.ctx, this.env);
                return this.logic[name](...args);
            }
        });
    }
}
forward(PlayerDO, Player);
forward(RoomDO, Room);
forward(MatchmakerDO, Queue);
forward(LimitDO, Limit);

// the socket is accepted with hibernation; pings are answered without waking the object
PlayerDO.prototype.fetch = function () {
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    pair[1].serializeAttachment({ authed: false });
    return new Response(null, { status: 101, webSocket: pair[0] });
};

export default { fetch: handle };

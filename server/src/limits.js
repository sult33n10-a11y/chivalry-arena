// Sliding-window counter. Kept in memory only: nothing about addresses is stored.
export class Limit {
    constructor() {
        this.hits = [];
    }
    hit(max, windowMs) {
        const now = Date.now();
        this.hits = this.hits.filter(t => now - t < windowMs);
        if (this.hits.length >= max) return false;
        this.hits.push(now);
        return true;
    }
}

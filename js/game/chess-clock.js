(function (A) {
    "use strict";
    A.ChessClock = class ChessClock {
        constructor(control, now = () => performance.now()) {
            this.now = now;
            this.remaining = { w: control.whiteMs ?? null, b: control.blackMs ?? null };
            this.increment = control.incrementMs || 0;
            this.active = null;
            this.startedAt = null;
        }
        get timed() {
            return this.remaining.w !== null;
        }
        start(color, at = this.now()) {
            if (this.active) throw new Error("clock");
            this.active = color;
            this.startedAt = at;
        }
        read(color, at = this.now()) {
            const remaining = this.remaining[color];
            if (remaining === null) return null;
            return this.active === color ? Math.max(0, remaining - Math.max(0, at - this.startedAt)) : remaining;
        }
        snapshot(at = this.now()) {
            return { w: this.read("w", at), b: this.read("b", at) };
        }
        stop(at = this.now(), addIncrement = false) {
            if (!this.active) return { used: 0, flagged: false };
            const color = this.active;
            const used = Math.max(0, at - this.startedAt);
            const left = this.read(color, at);
            this.active = null;
            this.startedAt = null;
            const flagged = this.timed && left === 0;
            this.remaining[color] = left === null ? null : left + (addIncrement && !flagged ? this.increment : 0);
            return { used, flagged };
        }
    };
})(Arena);

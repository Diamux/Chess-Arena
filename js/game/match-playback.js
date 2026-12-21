(function (A) {
    "use strict";
    const keys = new Map([
        ["ArrowLeft", -1],
        ["ArrowRight", 1],
        ["ArrowUp", -Infinity],
        ["ArrowDown", Infinity],
        ["Home", -Infinity],
        ["End", Infinity],
    ]);
    // The top engine line can be different from the move the bot actually played.
    A.playedScore = (move) =>
        move?.why?.selectedScore ??
        (move && move.info?.pv?.[0] === move.uci && !move.info.score?.bound ? move.info.score : null);
    A.playbackKey = (key) => keys.get(key) ?? null;
    A.MatchPlayback = class MatchPlayback {
        constructor(moves, state, draw, timers = window) {
            this.moves = moves;
            this.state = state;
            this.draw = draw;
            this.timers = timers;
            this.timer = null;
        }
        get cursor() {
            return this.state.cursor;
        }
        get mode() {
            return this.state.mode;
        }
        get speed() {
            return this.state.speed;
        }
        show(mode, cursor = this.cursor, scroll = false) {
            this.clear();
            this.state.mode = mode;
            this.state.cursor = mode === "live" ? this.moves.length : A.clamp(cursor, 0, this.moves.length);
            this.draw(scroll);
            this.sync();
        }
        setSpeed(speed) {
            if (!A.speeds.includes(speed)) return;
            this.state.speed = speed;
            this.clear();
            this.sync();
        }
        sync() {
            if (this.mode === "live" && this.cursor !== this.moves.length) {
                this.state.cursor = this.moves.length;
                this.draw(true);
            } else if (this.mode === "watch" && this.cursor < this.moves.length && this.timer === null) {
                const delay = this.speed === 100 ? 16 : 1000 / this.speed;
                this.timer = this.timers.setTimeout(() => {
                    this.timer = null;
                    if (this.mode !== "watch" || this.cursor >= this.moves.length) return;
                    this.state.cursor++;
                    this.draw(true);
                    this.sync();
                }, delay);
            }
        }
        clear() {
            if (this.timer !== null) this.timers.clearTimeout(this.timer);
            this.timer = null;
        }
    };
})(Arena);

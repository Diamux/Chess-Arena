(function (A) {
    "use strict";
    const tests = [];
    const test = (name, run) => tests.push({ name, run });
    const check = (condition, details = "Assertion failed") => { if (!condition) throw new Error(details); };
    function expectError(work, key) {
        try { work(); } catch (error) { check(error.message === key, error.message); return; }
        throw new Error("Expected " + key);
    }
    const moves = (game, list) => list.split(" ").map(uci => {
        const move = A.playUci(game, uci);
        check(move, uci);
        return move;
    });
    const position = game => new Map([[A.positionKey(game), 1]]);
    test("Binary moves round-trip including underpromotions and castling",()=>{
        const line=["e2e4","f7f8q","a7b8n","e1g1","a2a1r","a2a1b"];
        check(A.same(A.decodeMoves(A.encodeMoves(line.map(uci=>({uci})))),line));
        expectError(()=>A.decodeMoves(btoa("x")),"error.move");
        expectError(()=>A.decodeMoves(btoa("xx")),"error.move");
    });
    test("Profile sharing preserves historical colors and revisions",()=>{
        const white=A.snapshot(A.makePlayer("A")), black=A.snapshot(A.makePlayer("B"));
        const rows=[{white,black},{white,black:{...black,color:"#ffffff",revision:2}}];
        const packed=A.shareProfiles(rows);
        check(packed.profiles.length===3 && A.same(A.expandProfiles(packed),rows));
        packed.rows[0].black=90;
        expectError(()=>A.expandProfiles(packed),"error.data");
    });
    test("Every style pairing has sixteen indexed lines, with no cross-style substitution",()=>{
        const counts=new Map();
        for (const [i,row] of A.lines.entries()) {
            const key=row.w+"/"+row.b;
            counts.set(key,(counts.get(key)||0)+1);
            check(A.decodeMoves(row.line).length===row.length);
            check(row.totals.w.samples+row.totals.b.samples===(i>=512 ? 0 : row.length-(i<64?0:2)));
        }
        check(counts.size===64 && [...counts.values()].every(n=>n===16));
        const p=A.makePlayer("Attack","aggressive");
        check(A.librarySide(p,"aggressive") && !A.librarySide(p,"defensive"));
        p.personality.aggression--;
        check(!A.librarySide(p,"aggressive"));
    });
    test("Appearance defaults, legacy pieces and validation",()=>{
        const old=A.checkedSettings({pieceStyle:"sepia"});
        check(old.scheme==="light" && old.pieceStyle==="sepia");
        for (const [key,choices] of Object.entries(A.looks)) {
            for (const option of choices) check(A.checkedSettings({[key]:option})[key]===option);
            expectError(()=>A.checkedSettings({[key]:"unknown"}),"error.data");
        }
        expectError(()=>A.checkedSettings({darkField:"url(test)"}),"error.data");
        check(A.checkedSettings({lightField:"#abc123",outside:true}).outside);
    });
    test("Calendar overrides, Easter and the classic theme",()=>{
        for (const [month,day,name] of [[1,6,"christmas"],[1,7,"winter"],[4,5,"easter"],[4,9,"spring"],
            [7,1,"summer"],[10,24,"autumn"],[10,31,"halloween"],[12,15,"christmas"]]) {
            const date=new Date(2026,month-1,day);
            check(A.seasonAt(date)===name && A.seasonAt(date,"classic")==="classic");
        }
        check(A.seasonAt(new Date(2027,2,28))==="easter");
        check(A.checkedSettings({}).season==="auto");
    });
    test("Strength distributions stay in range without changing the search limit",()=>{
        const engine={...A.defaults.engine,searchMode:"nodes",nodeLimit:1122};
        for (const mode of ["skill","elo","bell","weighted"]) {
            const [low,high]=mode==="elo"?[1320,2200]:[1,20];
            const spec={mode,engine,low,high,weights:[0,0,0,1,0,0,0]};
            const values=new Set();
            for (let i=0;i<1024;i++) {
                const bot=A.drawEngine(spec,"test",i);
                check(A.same(bot,A.drawEngine(spec,"test",i)) && bot.nodeLimit===1122);
                const n=mode==="elo"?bot.targetElo:bot.skillLevel;
                check(n>=low && n<=high);
                values.add(n);
            }
            check(mode==="weighted"?values.size===1 && values.has(12):values.size>10);
        }
    });
    test("Standard explanations survive compact storage",()=>{
        const why=A.shortWhy({single:true,reason:"kept",uci:"e2e4",best:"e2e4",bestScore:null,selectedScore:null,
            loss:0,bonus:3,risk:0,noise:0,traits:{aggression:8,kingSafety:-5,defense:0},candidates:[{}]});
        const m={id:"x",compact:true,control:{},moves:[{uci:"e2e4",why,clocks:{w:null,b:null}}]};
        const row=A.unpackBlock(m,A.moveBlock(m)).moves[0];
        check(A.same(row.why,why) && Object.keys(row.why.traits).length===2 && !row.why.candidates.length);
    });
    test("Checkpoints resume a tournament and rollback preserves prior history",async()=>{
        const previous=A.store, mode=A.simulation;
        const db={players:[],queues:[],tournaments:[],matches:[]};
        const cfg={players:32,games:150,days:2,cups:1,size:16,queues:2,calendar:"weekend",
            matchmaking:{target50:true,initial:100,maximum:100}};
        const signal=new AbortController().signal;
        try {
            A.simulation=true;
            A.store={data:db,saved:null,transact:async(reason,fn)=>{
                const draft=A.clone(A.store.data);
                await fn(draft);
                A.store.data=A.clone(draft);
                A.store.saved=A.id();
            }};
            A.pauseRequested=false;
            await A.generateCommunity(cfg,n=>{if(n>=1) A.pauseRequested=true;},signal);
            const first=A.store.data.matches.map(m=>m.id);
            check(first.length>0 && A.store.data.pending.done===first.length);
            A.pauseRequested=false;
            await A.generateCommunity(null,()=>{},signal);
            const result=A.store.data;
            check(!result.pending && result.matches.length===150 && first.every((id,i)=>result.matches[i].id===id));
            check(A.tournamentProgress(result.tournaments[0],result.matches).complete);
            const ratings=A.getRatingIndex(result.matches);
            for (const m of result.matches.filter(m=>m.source)) {
                const {w,b}=ratings.changes.get(m.id);
                check(m.target50 && Math.abs(w.before-b.before)<=100);
            }
            await new Promise(resolve=>setTimeout(resolve,100));
            await A.generateCommunity({...cfg,games:8,cups:0,useRoster:true},()=>{A.pauseRequested=true;},signal);
            await A.finishCommunity(true);
            check(A.same(result,A.store.data));
        } finally { A.pauseRequested=false; A.store=previous; A.simulation=mode; }
    });
    test("Adding, copying and mixing rosters never changes original players",async()=>{
        const prior=A.store, mode=A.simulation;
        const players=[A.makePlayer("One"),A.makePlayer("Two")];
        const original=A.clone(players);
        const cfg={games:4,days:2,cups:0,queues:1,size:2,players:2};
        const signal=new AbortController().signal;
        try {
            A.simulation=true;
            A.store={data:{players,queues:[],matches:[],tournaments:[]}};
            for (const source of ["active","new","mix","copy"]) {
                const total=source==="mix" ? 4 : 2;
                const batch=await A.buildCommunity({...cfg,source,players:total,copies:players},()=>{},signal);
                const ids=batch.queues[0].playerIds;
                check(ids.length===total);
                check(players.every(p=>ids.includes(p.id)===(source==="active" || source==="mix")));
                check(batch.players.length===(source==="active"?0:2));
                check(batch.players.every(p=>!players.some(old=>old.id===p.id || old.name===p.name)));
                if (source==="copy") check(batch.players.every((p,i)=>A.same(p.engine,players[i].engine) && A.same(p.personality,players[i].personality)));
                check(A.same(original,players));
            }
        } finally { A.store=prior; A.simulation=mode; }
    });
    test("A paused copy batch resumes with its own players and can be discarded",async()=>{
        const prior=A.store, mode=A.simulation;
        const cfg={source:"copy",players:2,games:4,cups:0,size:2,queues:1,days:1,
            copies:[A.makePlayer("One"),A.makePlayer("Two")]};
        const signal=new AbortController().signal;
        try {
            A.simulation=true;
            const db={players:[A.makePlayer("Local")],matches:[],queues:[],tournaments:[]};
            A.store={data:A.clone(db),transact:async(reason,fn)=>fn(A.store.data)};
            A.pauseRequested=true;
            await A.generateCommunity(cfg,()=>{},signal);
            check(!A.store.data.pending.options.copies && A.store.data.players.length===3);
            await A.finishCommunity(true);
            check(A.store.data.players.length===1 && !A.store.data.queues.length);
            await A.generateCommunity(cfg,()=>{},signal);
            const ids=A.store.data.players.slice(1).map(p=>p.id);
            cfg.copies.length=0;
            A.pauseRequested=false;
            await A.generateCommunity(null,()=>{},signal);
            check(A.store.data.matches.length===4 && A.store.data.matches.every(m=>ids.includes(m.white.playerId) && ids.includes(m.black.playerId)));
        } finally { A.pauseRequested=false; A.store=prior; A.simulation=mode; }
    });
    test("Generator defaults to fresh games and renders both locales",()=>{
        const players=A.players, mode=A.simulation, lang=A.i18n.language;
        try {
            A.players=()=>[];
            for (const language of ["en","pl"]) {
                A.i18n.setLanguage(language);
                A.simulation=false;
                check(A.communityPanel().includes('id="community"'));
                A.simulation=true;
                const form=A.communityPanel();
                check(form.includes('data-t="sim.fresh" selected') && form.includes('data-t="sim.start" selected'));
                for (const [,key] of form.matchAll(/data-t="([^"]+)"/g)) check(A.i18n.has(key),key);
            }
        } finally { A.players=players; A.simulation=mode; A.i18n.setLanguage(lang); }
    });
    test("AutoArena nicknames, clocks and viewer preferences",()=>{
        for (const key of ["random","classic","chess","cosmic","forest"]) {
            const names=Array.from({length:1024},(_,i)=>A.nickName(key,"test",i));
            check(new Set(names).size===1024 && names.every(name=>name.length<=48));
        }
        check(A.checkedSettings({}).switchDelay===5);
        check(A.checkedSettings({switchDelay:0,fastMoves:true}).switchDelay===0);
        const control=A.arenas.blitz.controls[0], clock=new A.ChessClock(control);
        const fast=A.goCommand(control,clock,clock.snapshot(),A.defaults.engine,"w",0,20,true);
        check(fast.go.includes("depth 3") && fast.go.includes("wtime"));
    });
    test("AutoArena batch formats and live targets",async()=>{
        const previous=A.store;
        try {
            A.store={data:{settings:A.defaults.settings,players:[],queues:[],tournaments:[],matches:[]}};
            const cfg={players:8,games:40,days:2,cups:2,size:4,queues:2};
            const build=options=>A.buildCommunity({...cfg,...options},()=>{},new AbortController().signal);
            for (const format of ["return","swiss"]) {
                const b=await build({format});
                check(b.matches.length===40 && b.tournaments.every(t=>A.tournamentProgress(t,b.matches).complete));
            }
            const live=await build({fresh:true,liveOnly:true,live:true,rotation:["rapid","blitz"],weights:{rapid:1,blitz:3}});
            check(live.matches.length===0 && live.queues.every(q=>q.goal===14 && q.enabled && q.weights.blitz===3));
            check(live.tournaments.every(t=>t.phase==="running"));
        } finally { A.store=previous; }
    });
    test("Simulation scheduling, disjoint queues, results, cancellation and profile guards",async()=>{
        const previous=A.store, mode=A.simulation;
        const db={players:[],queues:[],tournaments:[],matches:[]};
        const cfg={players:32,games:500,days:7,cups:4,size:8,queues:4,live:true};
        const build=signal=>A.buildCommunity(cfg,()=>{},signal);
        const ctrl=new AbortController();
        const fails=async key=>{
            try { await build(ctrl.signal); } catch(error) { check(error.message===key || error.name===key); return; }
            check(false);
        };
        try {
            A.simulation=false;
            A.store={data:db};
            check(!A.simulation);
            const batch=await build(ctrl.signal);
            check(batch.matches.length===500 && batch.queues.length===4 && batch.tournaments.length===4);
            check(new Set(batch.queues.flatMap(q=>q.playerIds)).size===32);
            const ids=new Map(batch.queues.map(q=>[q.id,new Set(q.playerIds)]));
            let last="";
            for (const m of batch.matches) {
                check(m.startedAt>last && m.white.playerId!==m.black.playerId);
                last=m.endedAt;
                if (!m.event) check(ids.get(m.queueId).has(m.white.playerId) && ids.get(m.queueId).has(m.black.playerId));
                check(A.checkedMatch(m,true).result===m.result);
            }
            check(A.getRatingIndex(batch.matches).changes.size===500);
            for (const event of batch.tournaments) {
                const state=A.tournamentProgress(event,batch.matches);
                check(state.complete && state.results.size===28);
                check(A.tournamentPlacements(event,state).reduce((sum,r)=>sum+r.earnings,0)===10000);
            }
            const m=batch.matches[0];
            check(A.checkedMatch(m).moves.length===m.moves.length);
            const [header,row]=A.gameRows([m],new Map());
            check(header.length===row.length && row.at(-1)===m.sample && row[13]===null);
            check(A.checkedMatch(m).pgn.includes("SIM #"+m.sample));
            expectError(()=>A.checkedMatch({...m,termination:"flag"},true),"sim.invalid");
            db.players=batch.players;
            cfg.useRoster=true;
            db.players[0].personality.defense++;
            await fails("sim.custom");
            db.queues=batch.queues;
            await fails("sim.busy");
            ctrl.abort();
            await fails("AbortError");
        } finally { A.store=previous; A.simulation=mode; }
    });
    test("Compressed frames round-trip and reject a truncated archive",async()=>{
        if (!window.CompressionStream || !window.DecompressionStream) return;
        const m={white:{name:"W"},black:{name:"B"},id:"a",compact:true,control:{whiteMs:30},
            moves:[{uci:"e2e4",clocks:{w:29,b:30},analysisMs:1}]};
        const raw={kind:"szacharena-backup",matches:Array(257).fill(m)};
        const file=await A.compressBackup(raw);
        const restored=await A.readCompressed(file);
        check(restored.matches.length===257 && A.same(restored.matches[256],m));
        let rejected=false;
        try { await A.readCompressed(file.slice(0,-1)); } catch { rejected=true; }
        check(rejected);
    });
    test("Castling, en passant, promotion, and illegal moves", () => {
        const game = new Chess();
        moves(game, "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6");
        check(A.playUci(game, "e1g1").san === "O-O");
        check(game.get("f1").type === "r");
        const ep = new Chess();
        moves(ep, "e2e4 a7a5 e4e5 d7d5");
        check(A.playUci(ep, "e5d6").flags.includes("e"));
        check(!ep.get("d5"));
        const promotion = new Chess("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
        check(A.playUci(promotion, "a7a8n").promotion === "n");
        check(A.playUci(new Chess(), "e2e5") === null);
    });
    test("Result detection and automatic draw claims", () => {
        check(A.endedPosition(new Chess("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1"), 1).result === "1-0");
        check(A.endedPosition(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), 1).termination === "stalemate");
        check(A.endedPosition(new Chess("7k/8/6K1/8/8/8/1N6/8 w - - 0 1"), 1).termination === "deadPosition");
        const game = new Chess(), start = A.positionKey(game);
        moves(game, "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8");
        check(A.positionKey(game) === start && game.isThreefoldRepetition());
        check(A.endedPosition(game, 3).termination === "repeat3");
        check(A.endedPosition(game, 5).termination === "repeat5");
        check(A.endedPosition(new Chess("4k3/8/8/8/8/8/R7/4K3 w - - 100 51"), 1).termination === "rule50");
        check(A.endedPosition(new Chess("4k3/8/8/8/8/8/R7/4K3 w - - 150 76"), 1).termination === "rule75");
    });
    test("Monotonic clocks subtract elapsed time and add legal-move increments", () => {
        let now = 0;
        const clock = new A.ChessClock({ whiteMs: 3000, blackMs: 5000, incrementMs: 1000 }, () => now);
        clock.start("w");
        now = 420;
        check(clock.read("w") === 2580 && clock.read("b") === 5000);
        check(!clock.stop(now, true).flagged && clock.read("w") === 3580);
        clock.start("b");
        now += 1000;
        clock.stop();
        now += 500;
        check(clock.read("b") === 4000);
        clock.start("b");
        now += 4000;
        check(clock.stop(now, true).flagged && clock.read("b") === 0);
    });
    test("Increment applies once after completion and never restores a flagged clock", () => {
        const clock = new A.ChessClock({ whiteMs: 2000, blackMs: 3000, incrementMs: 2000 });
        clock.start("w", 0);
        check(clock.snapshot(350).w === 1650 && clock.snapshot(350).b === 3000);
        clock.stop(350);
        clock.start("w", 1000);
        check(!clock.stop(1320, true).flagged && clock.snapshot(1320).w === 3330);
        clock.stop(1350, true);
        clock.start("b", 1400);
        check(clock.stop(4400, true).flagged && clock.snapshot(4400).b === 0 && clock.snapshot(4400).w === 3330);
        check(A.clockLabel(599997, true) !== A.clockLabel(599801, true));
        check(A.clockLabel(59997, true).startsWith("1:00") && A.clockLabel(59900, true).startsWith("0:59"));
    });
    test("Time forfeits with clear mating material and with a bare king", () => {
        const position = new Chess("4k3/8/8/8/8/8/8/R3K3 b - - 0 1");
        check(A.flagResult(position, "b").result === "1-0");
        check(A.flagResult(position, "w").termination === "flagDraw");
    });
    test("UCI timed and untimed search commands", () => {
        const clock = new A.ChessClock({ whiteMs: 3000, blackMs: 5000, incrementMs: 150 });
        const engine = { ...A.defaults.engine, searchMode: "depth", depth: 7 };
        check(A.goCommand({}, clock, clock.snapshot(), engine).go ===
            "go wtime 3000 btime 5000 winc 150 binc 150 depth 7 movetime 110");
        const unlimited = new A.ChessClock({});
        check(A.goCommand({ search: { mode: "depth", value: 5 } }, unlimited, unlimited.snapshot(), engine).go === "go depth 5");
    });
    test("Rapid opening budget and clock reserve cap high-depth searches", () => {
        const control = A.arenas.rapid.controls[0], clock = new A.ChessClock(control);
        const engine = { ...A.defaults.engine, searchMode: "depth", depth: 80 };
        const opening = A.goCommand(control, clock, clock.snapshot(), engine, "b", 15);
        check(opening.go.includes("depth 80 movetime 1200") && opening.softStop === 1300);
        check(A.timedSearchBudget(600000, 600000, 0, 16) === 8500);
        check(A.timedSearchBudget(600000, 28, 0, 16) === 12);
        check(A.timedSearchBudget(600000, 4, 0, 16) === 1);
        const shorter = A.goCommand(control, clock, clock.snapshot(), { ...engine, searchMode: "movetime", moveTimeMs: 180 });
        check(shorter.go.endsWith("movetime 180"));
    });
    test("FEN and opening validation", () => {
        check(A.validFen(A.startFen) === A.startFen);
        expectError(() => A.validFen("4k3/8/8/8/8/8/8/4K3 w K - 0 1"), "error.fen");
        expectError(() => A.validFen("8/8/8/8/8/8/4k3/4K3 w - - 0 1"), "error.fen");
        expectError(() => A.loadOpening(A.startFen, "e4 e5 Qd6"), "error.opening");
        check(A.loadOpening(A.startFen, "e4 e7e5 Nf3").join(" ") === "e2e4 e7e5 g1f3");
    });
    test("Elo isolates arenas, player revisions, and repeated IDs", () => {
        const entry = (id, arenaId, result, whiteRev = 1) => ({
            id, arenaId, result, rated: true, status: "finished", termination: "checkmate",
            initialFen: A.startFen, startedAt: "2026-01-01T00:00:00.000Z",
            control: A.arenas[arenaId].controls[0],
            white: { playerId: "a", revision: whiteRev }, black: { playerId: "b", revision: 1 }
        });
        const rapid = entry("a", "rapid", "1-0"), bullet = entry("b", "bullet", "0-1");
        const mixed = A.getRatingIndex([rapid, bullet, rapid, entry("c", "blitz", "1-0", 2),
            { ...entry("d", "unlimited", "1-0"), rated: false },
            { ...entry("e", "blitz", "1-0"), status: "interrupted" }]);
        check(mixed.pools.rapid.get("a/1").current === 1516 && mixed.pools.rapid.get("b/1").current === 1484);
        check(mixed.pools.bullet.get("a/1").current === 1484 && mixed.pools.bullet.get("b/1").current === 1516);
        check(mixed.pools.rapid.get("a/1").provisional && mixed.pools.rapid.get("a/1").ratedGames === 1);
        check(mixed.pools.blitz.has("a/2") && !mixed.pools.blitz.has("a/1") && !mixed.pools.unlimited.size);
        check(mixed.changes.size === 3);
    });
    test("Round-robin schedules every pair, with a bye and reversed colors", () => {
        const roster = ["a", "b", "c", "d", "e"].map(playerId => ({ playerId }));
        const event = { roster, legs: 2, format: "round-robin" }, pairs = new Set();
        const initial = A.roundRobin(roster);
        for (const [index, fixture] of initial.entries()) {
            pairs.add([fixture.white.playerId, fixture.black.playerId].sort().join("/"));
            const reverse = A.tournamentFixture(event, index + initial.length);
            check(reverse.white === fixture.black && reverse.black === fixture.white && reverse.round === fixture.round + 5);
        }
        check(initial.length === 10 && pairs.size === 10);
        for (let round = 1; round <= 5; round++) {
            const sides = initial.filter(row => row.round === round).flatMap(row => [row.white, row.black]);
            check(sides.length === 4 && new Set(sides).size === 4);
        }
        check(A.totalFixtures(event) === 20 && A.tournamentFixture(event, 20) === null);
        check(A.tournamentFixture({ ...event, format: "cycle" }, 20).white === initial[0].white);
    });
    function testEvent(format, players, rounds = 3) {
        return { id: "league", format, legs: 1, rounds, rated: true, arenaId: "rapid", control: A.arenas.rapid.controls[0],
            roster: Array.from({ length: players }, (_, seed) => ({ playerId: "bot" + seed, name: "Bot " + seed, revision: 1 })) };
    }
    function resultFor(event, fixture, result) {
        return { id: "game-" + fixture.index, event: { tournamentId: event.id, fixture: fixture.index }, rated: event.rated,
            status: "finished", result, termination: result === "1/2-1/2" ? "repeat3" : "checkmate",
            arenaId: event.arenaId, control: event.control, initialFen: A.startFen, white: fixture.white, black: fixture.black,
            startedAt: "2026-01-01T00:00:00.000Z", endedAt: "2026-01-01T00:01:00.000Z" };
    }
    function runEvent(event, outcome = () => "1-0") {
        const results = [];
        for (let wave = 0; wave < 60; wave++) {
            const progress = A.tournamentProgress(event, results);
            if (progress.complete) return { progress, results };
            check(progress.waiting.length, "No playable fixture");
            const ids = progress.waiting.flatMap(row => [row.white.playerId, row.black.playerId]);
            check(ids.length === new Set(ids).size, "A player was assigned two simultaneous games");
            for (const fixture of progress.waiting) results.push(resultFor(event, fixture, outcome(fixture, progress)));
        }
        throw new Error("Tournament did not finish");
    }
    test("Swiss pairs by score, awards one bye per odd round, and resolves in deterministic order", () => {
        const event = testEvent("swiss", 7, 5);
        const { progress, results } = runEvent(event, fixture => fixture.index % 3 ? "1-0" : "1/2-1/2");
        check(progress.swiss.rounds.length === 5 && results.length === 15 && progress.champion);
        const played = results.map(row => [row.white.playerId, row.black.playerId].sort().join("/"));
        check(new Set(played).size === played.length);
        check(new Set(progress.swiss.rounds.map(round => round.bye.playerId)).size === 5);
        check(progress.swiss.standings.reduce((sum, row) => sum + row.points, 0) === 20);
        check(A.tournamentProgress(event, [...results].reverse()).champion === progress.champion);
        check(A.getRatingIndex(results).changes.size === 15);
    });
    test("Single elimination advances byes and uses the seed only after two drawn games", () => {
        const event = testEvent("single-elimination", 5);
        let tie = null;
        const { progress, results } = runEvent(event, fixture => {
            tie ??= fixture.index;
            return fixture.index === tie || fixture.index === tie + 1 ? "1/2-1/2" : "1-0";
        });
        const settled = progress.bracket.nodes.find(node => node.tie);
        check(progress.champion && results.length === 5 && settled.games.length === 2);
        check(settled.games[0].white.playerId === settled.games[1].black.playerId);
        check(settled.winner === event.roster.find(side => settled.slots.some(slot => slot.side === side)));
        check(progress.bracket.nodes.some(node => node.winner && !node.games.length));
    });
    test("Double elimination requires two losses and resets a final won by the lower bracket", () => {
        for (const count of [2, 4, 5, 8, 13, 16, 32]) {
            const event = testEvent("double-elimination", count);
            const { progress, results } = runEvent(event, (fixture, snapshot) => {
                if (fixture.bracket !== "final" || fixture.round !== 1) return fixture.index % 3 ? "1-0" : "0-1";
                const lower = snapshot.bracket.nodes.find(node => node.group === "final" && node.stage === 1).slots[1].side;
                return fixture.white === lower ? "1-0" : "0-1";
            });
            check(progress.bracket.nodes.at(-1).done && results.length === 2 * count - 1);
            check(progress.bracket.nodes.at(-1).games[0].white.playerId === progress.bracket.nodes.at(-2).games.at(-1).black.playerId);
            const losses = new Map(event.roster.map(side => [side.playerId, 0]));
            for (const match of results) {
                const loser = match.result === "1-0" ? match.black : match.white;
                losses.set(loser.playerId, losses.get(loser.playerId) + 1);
            }
            for (const [id, count] of losses) check(count === (id === progress.champion.playerId ? 1 : 2));
        }
    });
    test("Swiss playoffs use the top four and reject an unearned round result", () => {
        const event = testEvent("swiss-playoff", 6, 3);
        const { progress, results } = runEvent(event);
        const top = new Set(progress.swiss.standings.slice(0, 4).map(row => row.side.playerId));
        const last = results.at(-1);
        check(progress.swiss.rounds.length === 3 && progress.bracket.nodes.some(node => node.group === "losers"));
        check(results.slice(9).every(match => top.has(match.white.playerId) && top.has(match.black.playerId)));
        check(!A.tournamentProgress(event, [last]).accepted.has(last.id));
        const changed = { ...last, white: event.roster.find(side => !top.has(side.playerId)) };
        check(!A.tournamentProgress(event, [...results.slice(0, -1), changed]).accepted.has(changed.id));
    });
    test("Bracket series use BO1, BO3 and BO5 and stop on an uncatchable lead", () => {
        const event = { ...testEvent("single-elimination", 8), series: A.defaults.series };
        const { progress, results } = runEvent(event, (fixture, snapshot) => {
            const node = snapshot.bracket.nodes.find(row => row.fixtures.includes(fixture));
            const winner = node.slots[0].side;
            return fixture.white === winner ? "1-0" : "0-1";
        });
        const length = stage => progress.bracket.nodes.filter(node => node.stage === stage)
            .every(node => node.length === [1, 3, 5][stage - 1] && node.games.length === stage && node.points[0] === stage);
        check(length(1) && length(2) && length(3) && results.length === 11);
        const final = progress.bracket.nodes.at(-1);
        check(final.games[0].white.playerId === final.games[1].black.playerId);
        check(new Set(results.map(match => match.event.fixture)).size === results.length);
        const extra = resultFor(event, { ...final.fixtures.at(-1), index: final.fixtures.at(-1).index + 1 }, "1-0");
        check(!A.tournamentProgress(event, [...results, extra]).accepted.has(extra.id));
    });
    test("A tied series schedules a color-swapped tiebreak and keeps every draw", () => {
        const event = { ...testEvent("single-elimination", 2), series: { ...A.defaults.series, final: 3 } };
        const { progress, results } = runEvent(event, fixture => fixture.game <= 2 ? "1-0" : "1/2-1/2");
        const final = progress.bracket.nodes[0];
        check(final.tie && final.points[0] === 2 && final.points[1] === 2);
        check(final.fixtures[3].tiebreak && final.games[2].white.playerId === final.games[3].black.playerId);
        check(final.winner === event.roster[0] && results.length === 4 && results[3].result === "1/2-1/2");
    });
    test("Podium prizes follow final placement, split shared places, and conserve the pool", () => {
        const event = { ...testEvent("single-elimination", 4), prize: { pool: 1001, split: "podium" } };
        const running = A.tournamentProgress(event, []);
        check(A.tournamentPlacements(event, running).length === 0);
        const { progress } = runEvent(event);
        const rows = A.tournamentPlacements(event, progress);
        check(rows[0].side === progress.champion && rows[1].side === progress.bracket.runnerUp);
        check(rows.map(row => row.place).join(",") === "1,2,3,3");
        check(rows[2].lastPlace === 4 && rows[3].lastPlace === 4);
        check(rows.map(row => row.earnings).join(",") === "601,300,50,50");
        const swiss = { ...testEvent("swiss", 2, 1), prize: { pool: 1000, split: "podium" } };
        check(A.tournamentPlacements(swiss, runEvent(swiss).progress).map(row => row.earnings).join(",") === "700,300");
        const cycle = { ...testEvent("round-robin", 3), prize: { pool: 600, split: "winner" } };
        const roundRobin = runEvent(cycle).progress;
        check(roundRobin.champion && A.tournamentPlacements(cycle, roundRobin)[0].earnings === 600);
    });
    test("A bronze match settles third and fourth and holds the credits until it finishes", () => {
        const event = { ...testEvent("single-elimination", 4), series: { opening: 1, later: 1, final: 1 },
            thirdPlace: true, prize: { pool: 401, split: "all" } };
        const { progress, results } = runEvent(event);
        const bronze = progress.bracket.bronze;
        const old = A.tournamentProgress({ ...event, thirdPlace: false }, results);
        check(bronze.games.length === 1 && old.complete && old.results.size === 3);
        const beforeBronze = A.tournamentProgress(event, results.filter(match => !bronze.games.includes(match)));
        check(beforeBronze.champion && !beforeBronze.complete && A.tournamentPlacements(event, beforeBronze).length === 0);
        const rows = A.tournamentPlacements(event, progress);
        check(rows.map(row => row.place).join(",") === "1,2,3,4");
        check(rows[2].side === bronze.winner && rows[3].side === bronze.loser);
        check(rows.every(row => row.earnings > 0) && rows.reduce((sum, row) => sum + row.earnings, 0) === 401);
    });
    test("All-player pools pay each entrant and preserve every credit for 2 to 32 entrants", () => {
        for (let count = 2; count <= 32; count++) {
            for (const pool of [count, count + 1, 1001, A.maxPrizePool]) {
                const shares = A.prizesByPlace({ pool, split: "all" }, count);
                check(shares.length === count && shares.every((share, i) => share >= 1 && (!i || share <= shares[i - 1])));
                check(shares.reduce((sum, amount) => sum + amount, 0) === pool);
            }
        }
        const event = { ...testEvent("single-elimination", 8), prize: { pool: 1000, split: "all" } };
        const rows = A.tournamentPlacements(event, runEvent(event).progress);
        check(rows.at(-1).earnings > 0 && rows[3].earnings === rows[2].earnings &&
            rows.filter(row => row.place === 5).every(row => row.earnings === rows[4].earnings));
    });
    test("New prize presets preserve the pool and guarantee entry credits for every bot", () => {
        for (const split of Object.keys(A.prizePresets)) {
            for (const count of [2, 5, 16, 32]) {
                for (const pool of [count, count + 1, 1003, A.maxPrizePool]) {
                    const budget = A.prizeBudget({ pool, split }, count);
                    check(budget.participation >= count);
                    check(Object.values(budget).reduce((sum, part) => sum + part, 0) === pool);
                }
            }
        }
        const event = { ...testEvent("round-robin", 4), prize: { pool: 1003, split: "equal" } };
        const rows = A.tournamentPlacements(event, runEvent(event).progress);
        check(rows.map(row => row.earnings).join(",") === "251,251,251,250");
        check(rows.every(row => row.earnings === row.breakdown.participation));
    });
    test("A BO5 and a BO1 count equally toward performance even if the BO5 uses more games", () => {
        const event = { ...testEvent("single-elimination", 4), thirdPlace: true, series: { opening: 1, later: 1, final: 5 },
            prize: { pool: 1000, split: "performance" } };
        const { progress } = runEvent(event, (fixture, snapshot) => {
            const node = snapshot.bracket.nodes.find(row => row.fixtures.includes(fixture));
            return fixture.white === node.slots[0].side ? "1-0" : "0-1";
        });
        check(progress.bracket.nodes.find(node => node.championship).games.length === 3);
        const rows = A.tournamentPlacements(event, progress);
        check(rows.map(row => row.score).join(",") === "1000,500,500,0");
        check(rows.every(row => row.breakdown.participation >= 62 && !row.breakdown.placement));
        check(rows.reduce((sum, row) => sum + row.breakdown.performance, 0) === 750);
        check(rows[1].breakdown.performance - rows[2].breakdown.performance <= 1);
        check(rows[3].earnings === rows[3].breakdown.participation && rows[3].earnings > 0);
    });
    test("Swiss byes and interrupted attempts do not change performance percentages or credit totals", () => {
        const event = { ...testEvent("swiss", 5, 2), prize: { pool: 1001, split: "balanced" } };
        const { results } = runEvent(event, () => "1/2-1/2");
        const attempt = { ...results[0], id: "interrupted", status: "interrupted", result: "*", termination: "emergencyStop" };
        const progress = A.tournamentProgress(event, [attempt, ...results]);
        const rows = A.tournamentPlacements(event, progress);
        check(progress.swiss.rounds.some(round => round.bye) && rows.every(row => row.score === 500));
        const budget = A.prizeBudget(event.prize, rows.length);
        for (const key of A.prizeComponents) {
            check(rows.reduce((sum, row) => sum + row.breakdown[key], 0) === budget[key]);
        }
        check(rows.reduce((sum, row) => sum + row.earnings, 0) === 1001);
    });
    test("A multi-game grand final resets only after the lower bracket wins the series", () => {
        const event = { ...testEvent("double-elimination", 4), series: { opening: 1, later: 1, final: 3 },
            prize: { pool: 1000, split: "podium" } };
        const { progress } = runEvent(event, (fixture, snapshot) => {
            if (fixture.bracket !== "final") return "1-0";
            const lower = snapshot.bracket.nodes.at(-2).slots[1].side;
            return (fixture.white === lower) === (fixture.round === 1) ? "1-0" : "0-1";
        });
        const [final, reset] = progress.bracket.nodes.slice(-2);
        check(final.games.length === 2 && reset.games.length === 2 && final.winner === reset.loser);
        check(final.games.at(-1).white === reset.games[0].black && reset.winner === progress.champion);
        check(A.tournamentPlacements(event, progress).map(row => row.earnings).join(",") === "600,300,100,0");
    });
    test("Open matchmaking rotates opponents and colors, then respects rest time", () => {
        const players = ["a", "b", "c", "d"].map(id => ({ id, revision: 1 }));
        const match = { id: "open", arenaId: "rapid", startedAt: "2026-01-01T00:00:00.000Z",
            endedAt: "2026-01-01T00:00:05.000Z", status: "finished", white: { playerId: "a" }, black: { playerId: "b" } };
        const history = A.autoplayHistory([match], "rapid");
        const now = Date.parse(match.endedAt), ratings = new Map([["a/1", { current: 1500 }], ["c/1", { current: 1545 }]]);
        const keys = result => result.pair.map(player => player.id).join("");
        check(keys(A.autoplayPair(players, new Set(), history, ratings, 5000, now)) === "cd");
        const remaining = new Set(["c", "d"]);
        const resting = A.autoplayPair(players, remaining, history, ratings, 5000, now);
        check(!resting.pair && resting.waitUntil === now + 5000);
        check(keys(A.autoplayPair(players, remaining, history, ratings, 5000, now + 5000)) === "ba");
        const open = A.autoplayPair(players, new Set(["a"]), history, ratings, 0, now);
        check(new Set(open.pair.map(player => player.id)).size === 2);
        const near = A.autoplayPair(players, new Set(), A.autoplayHistory([], "rapid"), ratings, 0, now);
        check(keys(near) === "ab");
        const starting = A.autoplayPair(players, new Set(), A.autoplayHistory([], "rapid"), ratings, 0, now, true);
        check(new Set(starting.pair.map(player => player.id)).has("d") && starting.pair.every(player => !ratings.has(player.id + "/1")));
    });
    test("A mixed queue spreads work across arenas and rotates their official tempi", () => {
        const config = { ...A.defaults.queue, id: "club", rotation: ["bullet", "rapid"] };
        const stats = [{ arenaId: "bullet", games: 0, players: new Set(), controls: new Map() },
            { arenaId: "rapid", games: 0, players: new Set(), controls: new Map() }];
        const first = A.nextQueueMode(config, [], stats);
        const next = A.nextQueueMode(config, [{ ...first, queueId: "club", source: "autoplay" }], stats);
        check(first.arenaId === "bullet" && next.arenaId === "rapid");
        stats[0].games = stats[1].games = 1;
        stats[0].controls.set("1+0", 1);
        const secondBullet = A.nextQueueMode(config, [], stats);
        check(secondBullet.arenaId === "bullet" && secondBullet.control.id === "1+1" && A.isOfficialControl("bullet", secondBullet.control));
    });
    test("Workload limits account for CPU, memory, and existing settings", () => {
        check(A.hardwareCapacity(4, 2).tables === 2);
        check(A.hardwareCapacity(16, 8).tables === 16);
        check(A.hardwareCapacity(16, 8).automatic === 8);
        const settings = A.checkedSettings({ ...A.defaults.settings, tables: 1, searchThreads: 8, contrast: "high" });
        check(A.tableLimit(settings) === 1 && A.autoTableLimit(settings) === 1 && settings.contrast === "high");
        check(A.checkedSettings({}).searchThreads === 1 && A.sharedHashLimit(settings) === A.hardware.hashBudget);
    });
    test("Legacy autoplay becomes one queue, while saved queues keep separate controls", () => {
        const { parallel, ...legacy } = A.defaults.queue;
        const [migrated] = A.checkedQueues(undefined, { ...legacy, enabled: true });
        check(migrated.id === A.legacyQueueId && migrated.enabled && migrated.parallel === parallel);
        check(migrated.playerIds === null && A.queueIdFor({ source: "autoplay" }) === A.legacyQueueId);
        const lounge = { ...migrated, id: "lounge", name: "Lounge", arenaId: "rapid", tempo: "10+0", enabled: false };
        const restored = A.checkedQueues([migrated, lounge]);
        check(restored.length === 2 && restored[1].tempo !== restored[0].tempo && !restored[1].enabled);
        expectError(() => A.checkedQueues([migrated, migrated]), "error.conflict");
        expectError(() => A.checkedQueue({ ...lounge, playerIds: ["a", "a"] }), "error.data");
    });
    test("Player game breakdown keeps source, perspective, opening, and reviewed moves", () => {
        const mock = { id: "one", status: "finished", result: "1-0", source: "autoplay", termination: "checkmate",
            initialFen: A.startFen, startedAt: "2026-01-01T00:00:00.000Z", endedAt: "2026-01-01T00:00:10.000Z",
            moves: ["e4", "e5", "Nf3", "Nc6"].map((san, i) => ({ san, color: i % 2 ? "b" : "w" })),
            review: { rows: [{ grade: "best" }, { grade: "good" }, null, { grade: "mistake" }] } };
        const report = A.gameInsights([mock], () => "b");
        check(report.recent[0].outcome === "losses" && report.sources.get("autoplay").losses === 1);
        check(report.endings.get("checkmate").games === 1 && report.openings.has("1. e4 e5 2. Nf3 Nc6"));
        check(report.averageSeconds === 10 && report.reviewed === 2 && !report.grades.has("best"));
    });
    test("A tournament retry counts one result and advances only after the round", () => {
        const event = {
            id: "test", roster: ["a", "b", "c", "d"].map(playerId => ({ playerId, name: playerId, revision: 1 })),
            format: "round-robin", legs: 1, rated: true, arenaId: "rapid", control: A.arenas.rapid.controls[0]
        };
        const match = (id, index) => {
            const { white, black } = A.tournamentFixture(event, index);
            return { id, event: { tournamentId: event.id, fixture: index }, white, black, rated: true,
                startedAt: "2026-01-01T00:00:00.000Z", status: "finished", result: "1-0", termination: "checkmate",
                arenaId: event.arenaId, control: event.control, initialFen: A.startFen };
        };
        const first = match("a", 0), duplicate = match("b", 0), next = match("c", 1);
        const progress = A.tournamentProgress(event, [first, duplicate, { ...next, status: "interrupted" }]);
        check(progress.results.size === 1 && progress.attempts.size === 2);
        check(progress.waiting.length === 1 && progress.waiting[0].index === 1);
        const ratings = A.getRatingIndex([first, duplicate, next, { ...first, id: "d", event: undefined }]);
        check(ratings.changes.size === 3 && !ratings.changes.has(duplicate.id));
        check(A.tournamentProgress(event, [first, next]).nextFixture.index === 2);
        check(A.tournamentTable(event, progress.results)[0].points === 1);
    });
    test("Personality changes a legal choice and respects the evaluation cap", () => {
        const game = new Chess(), candidate = (move, value) => ({ pv: [move], score: { kind: "cp", value, bound: null } });
        const analysis = { bestmove: "a2a3", rows: [candidate("a2a3", 5), candidate("e2e4", 5)] };
        const preset = { preset: "custom", ...Object.fromEntries(A.traits.map(key => [key, 50])),
            centerControl: 100, randomness: 0, maxEvaluationLossCp: 20 };
        check(A.selectMove(game, analysis, A.presets.perfect, "a", 0, position(game)).uci === "a2a3");
        const selected = A.selectMove(game, analysis, preset, "a", 0, position(game));
        check(selected.uci === "e2e4" && selected.traits.centerControl > 0);
        analysis.rows[1].score.value = -30;
        check(A.selectMove(game, analysis, preset, "a", 0, position(game)).uci === "a2a3");
        check(game.fen() === A.startFen && A.seeded("abc", "1:e2e4") === A.seeded("abc", "1:e2e4"));
    });
    test("A personality cannot upgrade the move returned by a weaker Stockfish setting", () => {
        const game = new Chess(), row = (move, value) => ({ pv: [move], score: { kind: "cp", value, bound: null } });
        const handicap = { bestmove: "a2a3", rows: [row("e2e4", 90), row("a2a3", 25), row("d2d4", 24)] };
        const style = { ...A.presets.center_strategist, randomness: 0, maxEvaluationLossCp: 150 };
        const choose = (engine, reply = handicap) => A.selectMove(game, reply, style, "a", 0, position(game), engine);
        for (const engine of [{ strengthMode: "skill", skillLevel: 1 }, { strengthMode: "elo", targetElo: 1800 }]) {
            const result = choose(engine);
            check(result.uci !== "e2e4" && result.candidates.some(row => row.uci === "e2e4" && row.reason === "strengthGuard"));
            check(choose(engine, { ...handicap, rows: [handicap.rows[0], handicap.rows[2]] }).uci === "a2a3");
        }
        check(choose({ strengthMode: "skill", skillLevel: 20 }).uci === "e2e4");
        check(game.fen() === A.startFen);
    });
    test("An exchange-oriented profile distinguishes a trade from winning a free pawn", () => {
        const game = new Chess("4k3/8/2p5/3p4/4P1p1/5P2/8/4K3 w - - 0 1");
        const row = pv => ({ pv, score: { kind: "cp", value: 0, bound: null } });
        const reply = { bestmove: "f3g4", rows: [row(["f3g4"]), row(["e4d5", "c6d5"])] };
        const base = { preset: "custom", ...Object.fromEntries(A.traits.map(trait => [trait, 50])), randomness: 0,
            riskTolerance: 100, maxEvaluationLossCp: 10 };
        const pick = tradePreference => A.selectMove(game, reply, { ...base, tradePreference }, "seed", 0, position(game));
        check(pick(100).uci === "e4d5" && pick(0).uci === "f3g4");
        check(A.materialChange({ color: "w", captured: "r", promotion: "q" }, "w") === 1300);
    });
    test("Custom styles preserve the original plan, specialties and all temperament settings",()=>{
        const original=A.presets.king_hunter;
        const copy=A.checkedPersonality({...original,...A.identity(original),preset:"custom"});
        check(A.same(A.identity(original),A.identity(copy)));
        expectError(()=>A.checkedPersonality({...copy,focus:["bad"]}),"error.data");
        const game=new Chess(), analysis={bestmove:"e2e4",rows:["e2e4","d2d4","b1c3"].map(uci=>
            ({pv:[uci],score:{kind:"cp",value:20,bound:null}}))};
        const choose=p=>A.selectMove(game,analysis,p,"test",0,position(game),A.defaults.engine);
        check(A.same(choose(copy),choose(original)));
        check(choose(copy).decision.plan==="attack");
        check(A.searchWidth(A.defaults.engine,{mode:"quality"},game,20)===8);
        check(A.searchWidth(A.defaults.engine,{mode:"quality",fast:true},game,20)===4);
        check(A.searchWidth({...A.defaults.engine,multiPV:1},{mode:"quality"},game,20)===1);
        for(let i=0;i<100;i++)check(A.selectMove(game,analysis,A.presets.perfect,String(i),0,position(game),
            {strengthMode:"rookie"}).uci==="e2e4");
    });
    test("Learning requires a finished real game and reviews change decisions without modifying DNA",()=>{
        const player=A.makePlayer("Ares","aggressive"), rival=A.makePlayer("Kai","defensive");
        const players=[player,rival], white=A.snapshot(player),black=A.snapshot(rival),game=new Chess();
        const settings={...A.defaults.settings,bookMemory:false};
        const analysis={bestmove:"a2a3",rows:["a2a3","h2h3"].map(uci=>({pv:[uci],score:{kind:"cp",value:0,bound:null}}))};
        const choose=()=>A.selectMove(game,analysis,player.personality,"seed",0,position(game),player.engine,
            A.minds(white,black,players,settings).w);
        const first=choose(), record={white,black,rated:true,initialFen:A.startFen,status:"finished",control:{},
            moves:[{uci:first.uci,why:first}],evolution:{version:2},review:{rows:[{lossCp:180}]}};
        for(const patch of [{sample:0},{imported:true},{status:"interrupted"},{status:"in_progress"},{evolution:null}])
            A.learn(players,settings,{...record,...patch});
        A.learn(players,{freeze:true},record);
        check(!player.career);
        A.learn(players,settings,record);
        check(player.career.xp===100 && choose().uci===first.uci);
        A.learn(players,settings,record,true);
        check(player.career.games===1 && player.career.errors.length===1 && choose().uci!==first.uci);
        check(A.same(white,A.snapshot(player)) && A.same(A.checkedPlayer(player).career,player.career));
        const corrupted=A.clone(player);
        corrupted.career.queue=[["invalid","e2e4",0]];
        expectError(()=>A.checkedPlayer(corrupted),"error.fen");
        settings.errorMemory=false;
        check(choose().uci===first.uci);
        player.growth="off";
        A.learn(players,settings,record);
        check(player.career.games===1);
    });
    test("Five thousand training updates preserve personality, bound progress and retain a reproducible snapshot",()=>{
        const p=A.makePlayer("Atlas","positional"), q=A.makePlayer("B","perfect");
        const white=A.snapshot(p),black=A.snapshot(q),players=[p,q],settings=A.defaults.settings;
        const m={white,black,rated:true,status:"finished",initialFen:A.startFen,control:{},result:"1-0",
            evolution:{version:2},moves:[{uci:"e2e4",why:{loss:2}}]};
        for(let n=0;n<5000;n++)A.learn(players,settings,m);
        const ctx=A.minds(white,black,players,settings);
        check(ctx.w.progress===1 && p.career.xp===500000 && p.career.book.length===1 && p.career.book[0][2]===5000);
        check(!q.career && A.same(A.snapshot(p),white) && A.checkedPlayer(p).career.rivals.length===1);
    });
    test("A shallow line cannot spend a deep-search risk budget",()=>{
        const game=new Chess(),reply={bestmove:"a2a3",rows:["a2a3","e2e4"].map((uci,i)=>({
            depth:3,pv:[uci],score:{kind:"cp",value:20-19*i,bound:null}
        }))};
        const why=A.selectMove(game,reply,A.presets.center_strategist,"shallow",0,position(game),A.defaults.engine);
        check(why.uci==="a2a3" && why.candidates.some(r=>r.reason==="loss"));
    });
    test("Tactical safety overrides preferences, including mating lines",()=>{
        const game=new Chess(),analysis={bestmove:"d2d4",rows:[
            {pv:["d2d4"],score:{kind:"mate",value:2,bound:null}},{pv:["e2e4"],score:{kind:"cp",value:500,bound:null}}]};
        for(const preset of Object.values(A.presets))
            check(A.selectMove(game,analysis,preset,"mate",0,position(game),A.defaults.engine).uci===analysis.bestmove);
    });
    test("Versioned player data validation", () => {
        const player = A.makePlayer("Sample");
        check(A.checkedPlayer(player).name === "Sample");
        expectError(() => A.checkedPlayer({ ...player, schemaVersion: 99 }), "error.version");
        expectError(() => A.checkedPlayer({ ...player, engine: { ...player.engine, hashMB: 999999 } }), "error.data");
        expectError(() => A.checkedPlayer({ ...player, avatar: "http://example.invalid/a.png" }), "error.data");
    });
    test("Playback reveals one queued ply per second and can switch to live", () => {
        const queued = [{ uci: "e2e4" }, { uci: "e7e5" }, { uci: "g1f3" }];
        const state = { mode: "watch", cursor: 0, speed: 1 };
        let task, delay, automatic;
        const clock = {
            setTimeout(run, ms) { task = run; delay = ms; return 0; },
            clearTimeout() { task = null; }
        };
        const view = new A.MatchPlayback(queued, state, advancing => { automatic = advancing; }, clock);
        view.sync();
        check(view.cursor === 0 && delay === 1000);
        task();
        check(view.cursor === 1 && automatic && queued.length === 3);
        view.setSpeed(2);
        check(delay === 500);
        view.show("live");
        check(!task && view.cursor === 3 && !automatic);
        queued.push({ uci: "b8c6" });
        view.sync();
        check(view.cursor === 4 && automatic);
        view.show("manual", 2);
        check(!task && view.cursor === 2);
    });
    test("Playback keyboard commands step and jump in both directions", () => {
        check(A.playbackKey("ArrowLeft") === -1 && A.playbackKey("ArrowRight") === 1);
        check(A.playbackKey("Home") === -Infinity && A.playbackKey("End") === Infinity);
        check(A.playbackKey("ArrowUp") === -Infinity && A.playbackKey("ArrowDown") === Infinity);
        check(A.playbackKey("Tab") === null && A.playbackKey("constructor") === null);
    });
    test("Player identity ignores name and revision when checking self-play", () => {
        const first = { playerId: "a", name: "Knight", revision: 1 };
        check(A.isSelfPlay(first, { ...first, name: "Rook", revision: 2 }));
        check(!A.isSelfPlay(first, { ...first, playerId: "b" }));
        check(!A.isSelfPlay({ playerId: null }, { playerId: null }));
    });
    test("All 20 presets are selectable and the new profiles pass validation", () => {
        const grouped = Object.values(A.presetGroups).flat();
        check(grouped.length === 20 && new Set(grouped).size === grouped.length);
        for (const id of grouped) {
            check(A.checkedPersonality(A.presets[id]).preset === id);
            check(A.i18n.has("style." + id) && A.i18n.has("style.desc." + id));
        }
        check(A.presets.materialist.riskTolerance < A.presets.king_hunter.riskTolerance);
        check(A.presets.counterattack.defense > A.presets.initiative.defense);
    });
    test("Review distinguishes ordinary loss, lost mates, and candidate sacrifices", () => {
        const cp = value => ({ kind: "cp", value, bound: null });
        const mate = value => ({ kind: "mate", value, bound: null });
        check(A.judgeReviewMove(cp(50), cp(40)).grade === "best");
        check(A.judgeReviewMove(cp(50), cp(0)).grade === "good");
        check(A.judgeReviewMove(cp(50), cp(-50)).grade === "inaccuracy");
        check(A.judgeReviewMove(cp(50), cp(-150)).grade === "mistake");
        check(A.judgeReviewMove(cp(50), cp(-151)).grade === "blunder");
        check(A.judgeReviewMove(mate(2), cp(890)).reason === "missesMate");
        check(A.judgeReviewMove(cp(22), mate(-4)).reason === "allowsMate");
        check(A.judgeReviewMove(mate(-7), mate(-3)).reason === "shortensMate");
        check(A.judgeReviewMove(cp(22), { ...cp(22), bound: "lowerbound" }) === null);
        check(A.reviewSacrifice("4k3/5p2/8/8/2B5/8/P7/4K3 w - - 0 1", ["c4f7", "e8f7", "a2a3"]) === 230);
        check(A.reviewLine(A.startFen, ["e2e4", "e7e2"]) === null);
    });
    test("Parallel PL and EN dictionaries and plural forms", () => {
        const old = A.i18n.language;
        try {
            check(A.same(A.i18n.keys("pl").sort(), A.i18n.keys("en").sort()));
            A.i18n.setLanguage("pl");
            check(A.t("notice.imported", { count: 2, number: 2 }).includes("rekordy"));
            A.i18n.setLanguage("en");
            check(A.t("notice.imported", { count: 1, number: 1 }) === "Imported 1 record.");
        } finally { A.i18n.setLanguage(old); }
    });
    test("Fresh simulation uses the active custom profile on every Stockfish turn",async()=>{
        const prior=A.store, mode=A.simulation, select=A.selectMove, decisions=[];
        const players=[A.makePlayer("A","custom"),A.makePlayer("B","defensive")];
        players[0].personality.aggression=99;
        try {
            A.simulation=true;
            A.store={data:{queues:[],tournaments:[],matches:[],players}};
            A.selectMove=(...args)=>{
                decisions.push(args[2]);
                return select(...args);
            };
            const cfg={players:2,games:1,days:1,cups:0,queues:1,size:2,useRoster:true,fresh:true};
            const {matches:[game]}=await A.buildCommunity(cfg,()=>{},new AbortController().signal);
            check(game.batch && game.sample==null && decisions.length===game.moves.length);
            check(decisions.every((p,i)=>A.same(p,(i%2 ? game.black : game.white).personality)));
            check(decisions.some(p=>p.aggression===99));
            const checked=A.checkedMatch(game);
            check(checked.pgn.includes("SF batch") && checked.moves.at(-1).fen);
            check(game.styleTotals.w.samples+game.styleTotals.b.samples===decisions.length);
            A.simulation=false;
            check(A.checkedMatch(game).batch);
        } finally { A.selectMove=select; A.store=prior; A.simulation=mode; }
    });
    test("Real offline Stockfish workers, alternating positions, and cancellation", async () => {
        const engines = [new A.Stockfish(false), new A.Stockfish(false)];
        try {
            const info = await Promise.all(engines.map(engine => engine.init(A.defaults.engine)));
            check(engines[0].worker !== engines[1].worker && info.every(row => row.name.includes("Stockfish 17.1")));
            check(info[0].options.Threads.max === 1 && info[0].options.UCI_Elo.max > info[0].options.UCI_Elo.min);
            const after = new Chess();
            A.playUci(after, "e2e4");
            const replies = await Promise.all(engines.map((engine, i) => engine.analyze({
                position: i ? "position startpos moves e2e4" : "position startpos",
                go: "go depth 5", expected: A.defaults.engine.multiPV, generation: i, timeout: 10000
            })));
            check(A.findMove(new Chess(), replies[0].bestmove) && A.findMove(after, replies[1].bestmove));
            check(replies.every((reply, i) => reply.generation === i && reply.info.nodes > 0 && reply.rows.length > 1));
            const canceled = engines[0].analyze({
                position: "position startpos", go: "go depth 28", expected: 4, generation: 3, timeout: 10000
            }).then(() => false, error => error.message === "error.engineCancelled");
            engines[0].close();
            check(await canceled);
        } finally { engines.forEach(engine => engine.close()); }
    });
    test("One Stockfish worker can change playing strength and MultiPV between turns", async () => {
        const engine = new A.Stockfish(false), sent = [];
        const send = engine.send.bind(engine);
        engine.send = command => { sent.push(command); send(command); };
        const weak = { ...A.defaults.engine, skillLevel: 1, strengthMode: "skill", multiPV: 4 };
        const strong = { ...weak, strengthMode: "full", multiPV: 1 };
        try {
            await engine.init(weak);
            const worker = engine.worker;
            const start = await engine.analyze({ position: "position startpos", go: "go depth 5", expected: 4, generation: 1, timeout: 8000 });
            await engine.configure(strong, 1, true);
            const answer = await engine.analyze({ position: "position startpos moves " + start.bestmove,
                go: "go depth 5", expected: 1, generation: 2, timeout: 8000 });
            const game = new Chess();
            check(A.playUci(game, start.bestmove) && A.playUci(game, answer.bestmove));
            check(engine.worker === worker && answer.rows.length === 1);
            check(sent.includes("setoption name Skill Level value 1") && sent.includes("setoption name Skill Level value 20"));
            const before = sent.length;
            check(engine.configure(strong, 1) === undefined && sent.length === before);
        } finally { engine.close(); }
    });
    test("The bundled Stockfish accepts real UCI Elo limits and turns them off for full strength", async () => {
        const engine = new A.Stockfish(false), sent = [];
        const send = engine.send.bind(engine);
        engine.send = command => { sent.push(command); send(command); };
        const config = { ...A.defaults.engine, strengthMode: "elo", targetElo: 1320 };
        try {
            const { options } = await engine.init(config);
            check(options.UCI_Elo.min === 1320 && options.UCI_Elo.max === 3190);
            await engine.configure({ ...config, targetElo: 3190 }, 1, true);
            await engine.configure({ ...config, strengthMode: "full" }, 1, true);
            check(sent.includes("setoption name UCI_Elo value 1320") && sent.includes("setoption name UCI_Elo value 3190"));
            check(sent.includes("setoption name UCI_LimitStrength value true") && sent.includes("setoption name UCI_LimitStrength value false"));
            const result = await engine.analyze({ position: "position startpos", go: "go depth 4", expected: 4, generation: 1, timeout: 8000 });
            check(A.findMove(new Chess(), result.bestmove));
        } finally { engine.close(); }
    });
    test("Real post-game review can cancel, resume, and reanalyze moves outside MultiPV", async () => {
        const chess = new Chess();
        const record = {
            status: "finished", initialFen: A.startFen,
            moves: moves(chess, "f2f3 e7e5 g2g4 d8h4").map(move => ({ uci: A.uciMove(move), fen: move.after }))
        };
        const queries = [];
        const original = A.Stockfish.prototype.analyze;
        A.Stockfish.prototype.analyze = function (request) {
            queries.push(request.go);
            return original.call(this, request);
        };
        try {
            const abort = new AbortController();
            const partial = await A.runGameReview(record, null, () => abort.abort(), abort);
            check(partial.rows.length === 1);
            const full = await A.runGameReview(record, partial, () => {}, new AbortController());
            check(full.rows.length === 4 && A.same(partial.rows[0], full.rows[0]));
            check(queries.some(command => command.includes("searchmoves")));
            check(full.rows[2]?.reason === "allowsMate" && full.rows[3]?.reason === "keepsMate");
            check(A.same(A.checkedReview(full, record), full));
            const corrupted = A.clone(full);
            corrupted.rows[3].line = ["d8h4", "a1a8"];
            expectError(() => A.checkedReview(corrupted, record), "error.move");
        } finally { A.Stockfish.prototype.analyze = original; }
    });
    test("Automatic pacing protects opening moves and responds to time pressure", () => {
        const c = A.arenas.classical.controls[0], k = new A.ChessClock(c);
        const first = A.goCommand(c, k, k.snapshot(), A.defaults.engine);
        check(!first.go.includes("depth") && first.softStop < 1000);
        const budget = (left, legal) => A.clockBudget(c.whiteMs, left, 0, 32, legal);
        check(budget(1000000, 35) > budget(60000, 35));
        check(budget(60000, 1) < budget(60000, 35));
        check(budget(50, 20) < 50);
    });
    test("Large bot queues retain 1024 unique cards", () => {
        const playerIds = Array.from({ length: 1024 }, (_, n) => "bot" + n);
        const queue = { ...A.defaults.queue, id: "club", name: "Club", playerIds };
        check(A.checkedQueue(queue).playerIds.length === 1024);
        expectError(() => A.checkedQueue({ ...queue, playerIds: [...playerIds, "overflow"] }), "error.data");
        check(A.hardwareCapacity(32, 8).tables === 32 && A.hardwareCapacity(32, 4).tables === 8);
    });
    test("Target 50 prefers stronger or weaker rivals without crossing the Elo window", () => {
        const players = ["a","b","c","d","e"].map(id => ({id, revision:1}));
        const ratings = new Map(players.map((p,i) => [p.id+"/1", {current:[1500,1500,1545,1455,1565][i]}]));
        const history = A.autoplayHistory([], "rapid");
        function rival(score, count, target50 = true) {
            history.recent.set("a/1", Array(count).fill(score));
            return A.queuePairs(players,new Set(),history,ratings,0,500,{...A.matchDefaults,target50}).pair[1].id;
        }
        check(rival(1,20) === "c" && rival(0,20) === "d");
        check(rival(1,4) === "b" && rival(0.5,20) === "b" && rival(1,20,false) === "b");
    });
    test("Target form counts only the last 20 local queue games per revision and arena", () => {
        const games = Array.from({length:25}, (_,i) => ({ id:String(i), endedAt:new Date(1000+i).toISOString(),
            status:"finished", source:"autoplay", arenaId:"rapid", control:{id:"10+0"}, result:i < 5 ? "0-1" : "1-0",
            white:{playerId:"a",revision:2}, black:{playerId:"b",revision:1} }));
        const last = games.at(-1);
        const history = A.autoplayHistory([...games, {...last, imported:true, result:"0-1"},
            {...last,source:undefined,result:"0-1"}, {...last,arenaId:"blitz",result:"0-1"}], "rapid");
        check(!history.recent.has("a/1") && history.recent.get("a/2").length === 20);
        check(history.recent.get("a/2").every(s => s === 1) && history.recent.get("b/1").every(s => s === 0));
    });
    test("Queue settings keep old games distinct and reject conflicting selection modes", () => {
        const q = {...A.defaults.queue,id:"club",name:"Club"};
        check(!A.checkedQueue(q).matchmaking.target50);
        const mode = A.checkedQueue({...q, matchmaking:{target50:true,random:true,byElo:false}}).matchmaking;
        check(mode.target50 && mode.byElo && !mode.random);
        check(A.targetState({}) === "na" && A.targetState({source:"autoplay"}) === "unknown");
        check(A.targetState({source:"autoplay",target50:false}) === "off");
    });
    test("Report separates win rate, draw-adjusted score and profile deviation", () => {
        const white = {playerId:"a", name:"<b>",revision:1, personality:{preset:"balanced"}};
        const black = {...white, playerId:"b", name:"=2+2"};
        const games = Array.from({length:5}, (_,i) => ({id:String(i),arenaId:"rapid",source:"autoplay",target50:true,
            white,black,control:{label:"10+0"},moves:[],termination:"checkmate",result:i===4?"1/2-1/2":"1-0"}));
        const sides = new Map(games.map(m=>[m.id,[["w",white],["b",black]]]));
        const groups = A.reportGroups(games,sides,new Map());
        check(groups.comparison[0].slice(1).join() === "5,20,,2,40");
        const rows = A.playerRows(groups.players);
        check(rows[1][10] === 80 && rows[1][11] === 90 && rows[2][11] === 10);
        check(!A.reportHTML(groups,["<script>"]).includes("<script>"));
        games[0].target50=false;
        const split=A.reportGroups(games,sides,new Map());
        const html=A.reportHTML(split,[],null,["players"]);
        check(split.players.length===4 && html.split("<tr>").length===4 && !html.includes(A.t("club.target50")));
        const data = A.gameRows(games,new Map());
        check(data[0].length === data[1].length && data.length === 6);
    });
    test("Spreadsheet exports preserve text, numeric cells, local delimiters and ZIP structure", async () => {
        const old = A.i18n.language;
        try {
            for (const lang of ["pl","en"]) {
                A.i18n.setLanguage(lang);
                const rows = [["A","B","C"],["=1+1",'Łódź "A"',-3.5]];
                const csv = A.csv(rows);
                check(csv.includes("'=1+1") && csv.includes('Łódź ""A""') && csv.includes(lang==="pl"?";-3,5":",-3.5"));
                const bytes = new Uint8Array(await A.workbook([["Test",rows]]).arrayBuffer());
                const text = new TextDecoder().decode(bytes);
                check(text.startsWith("PK") && text.includes("<v>-3.5</v>") && !text.includes("<f>") && text.includes("=1+1"));
            }
        } finally { A.i18n.setLanguage(old); }
    });
    test("Target rejects opposite rating bands even with only two available players", () => {
        for (const values of [[1500,1510,1520], [1499,1500,1500,1500,1500,1500,1500,1501],
            Array.from({length:1024}, (_,i) => 1500 + i/100)]) {
            const players = values.map((v,i)=>({id:"p"+i,revision:1}));
            const busy = new Set(players.slice(1,-1).map(p=>p.id));
            const ratings = new Map(players.map((p,i)=>[p.id+"/1",{current:values[i]}]));
            const pair = target50 => A.queuePairs(players,busy,A.autoplayHistory([],"rapid"),ratings,0,500,
                {...A.matchDefaults,target50}).pair;
            check(pair(false) && !pair(true));
        }
    });
    test("Target ceiling survives long waits and loose settings, tied players remain eligible", () => {
        const players = ["a","b"].map(id=>({id,revision:1}));
        for (const gap of [0,100,101]) {
            const ratings = new Map([["a/1",{current:1500}],["b/1",{current:1500+gap}]]);
            const pair = now => A.queuePairs(players,new Set(),A.autoplayHistory([],"rapid"),ratings,0,now,
                {...A.matchDefaults,target50:true,maximum:3000},"hard"+gap).pair;
            check(Boolean(pair(1)) === (gap===0));
            check(Boolean(pair(150001)) === (gap<=100));
        }
    });
    test("Windows expand on schedule without ever crossing the cap", () => {
        const players = ["a","b"].map(id=>({id,revision:1}));
        const history = A.autoplayHistory([],"rapid");
        for (const [gap,delay] of [[51,10000],[101,30000],[151,60000],[205,120000],[251,Infinity]]) {
            const ratings = new Map([["a/1",{current:2000}],["b/1",{current:2000-gap}]]);
            const pair = t => A.queuePairs(players,new Set(),history,ratings,0,t,A.matchDefaults,"test"+gap).pair;
            check(!pair(1));
            if (isFinite(delay)) { check(!pair(delay)); check(pair(delay+1)); }
            else check(!pair(9999999));
        }
    });
    test("An isolated leader does not block two other pairs", () => {
        const players = ["a","b","c","d","e"].map(id=>({id,revision:1}));
        const ratings = new Map(players.map((p,i)=>[p.id+"/1",{current:[2800,1400,1410,2000,1990][i]}]));
        const {pairs} = A.queuePairs(players,new Set(),A.autoplayHistory([],"rapid"),ratings,0,500,A.matchDefaults,"batch",2);
        check(pairs.length===2 && !pairs.flat().some(p=>p.id==="a") && new Set(pairs.flat()).size===4);
    });
    test("Eligibility uses the requested arena, current revision and ten rated games", () => {
        const players = ["a","b","c","d"].map(id=>({id,name:id,revision:1,engine:A.defaults.engine}));
        const pool = new Map([["a/1",{current:2300,ratedGames:10}],["b/1",{current:2400,ratedGames:9}],
            ["c/1",{current:1800,ratedGames:30}],["d/2",{current:2500,ratedGames:100}]]);
        const rows=A.screenRoster(players,{min:2200,games:0,established:true,arena:"rapid"},{rapid:pool},"bullet");
        check(rows.map(r=>r.reason).join("/") === "games//elo/unrated");
    });
    test("Professional and custom awards conserve the pool and share ties", () => {
        const payouts=A.prizesByPlace({pool:100000,split:"professional"},16);
        check(payouts.slice(0,4).join() === "40000,20000,12000,8000");
        for (const split of ["professional","major"]) for (const count of [2,3,8,16,128,1024]) {
            const awards = A.prizesByPlace({pool:100003,split,paid:64},count);
            check(awards.reduce((a,b)=>a+b,0)===100003);
        }
        const prize=A.checkedPayout({pool:100,split:"custom",weights:[60,30,10]},4);
        const paid=A.tournamentAwards(prize,[1,2,3,3].map(place=>({place,lastPlace:place===3?4:place})),{});
        check(paid.map(p=>p.earnings).join()==="60,30,5,5");
        expectError(()=>A.checkedPayout({...prize,weights:[90]},4),"club.badSplit");
    });
    test("1024 entrants finish synthetic Swiss and knockout schedules", () => {
        for(const format of ["swiss","single-elimination","double-elimination","swiss-playoff"]) {
            const event=testEvent(format,1024,10);
            const {progress,results}=runEvent(event);
            check(progress.complete && A.tournamentPlacements(event,progress).length===1024);
            if(format==="swiss") check(results.length===5120);
            if(format==="single-elimination") check(results.length===1023);
        }
    });
    test("Nearby seeds meet while classic seeding remains available", () => {
        const event=testEvent("single-elimination",8);
        check(A.tournamentProgress(event,[]).waiting[0].black.playerId==="bot7");
        check(A.tournamentProgress({...event,seeding:"near"},[]).waiting[0].black.playerId==="bot1");
    });
    test("Incremental Elo matches a rebuild and settles at ten games", () => {
        const event=testEvent("cycle",2), list=[];
        const index=A.getRatingIndex([]);
        for(let i=0;i<10;i++) {
            const game=resultFor(event,A.tournamentFixture(event,i),"1-0");
            list.push(game); A.getRatingIndex([game],index);
        }
        check(!index.pools.rapid.get("bot0/1").provisional);
        check(A.same([...index.changes],[...A.getRatingIndex(list).changes]));
    });
    test("Profile accents and favorites survive validation without changing the engine revision", () => {
        const p=A.makePlayer("Club");
        check(A.profileColors.length===12 && !A.checkedPlayer(p).favorite);
        for (const color of A.profileColors) {
            const saved=A.checkedPlayer({...p,avatar:null,color,favorite:true});
            check(saved.favorite && saved.revision===1 && A.avatar(null,28,saved.color).includes(color));
        }
        check(!A.avatar("bN",24,"red;display:none").includes("display:none"));
        expectError(()=>A.checkedPlayer({...p,color:"red"}),"error.data");
    });
    test("Opening recognition distinguishes lines after the fourth ply", () => {
        const classify = line => A.opening({initialFen:A.startFen,moves:line.split(" ").map(san=>({san}))});
        check(classify("e4 e5 Nf3 Nc6 Bb5")==A.t("book.ruy"));
        check(classify("e4 e5 Nf3 Nc6 Bc4")==A.t("book.italian"));
        check(classify("d4 Nf6 Nf3 d5 Bf4")==A.t("book.london"));
        check(classify("e4 c5")==A.t("book.sicilian"));
    });
    test("Compact games keep scored move choices and SAN-derived details", () => {
        const m={status:"finished", moves:[{color:"w",san:"exd8=Q+",uci:"e7d8q",why:{best:"e7e8q",loss:20}},
            {color:"b",san:"O-O",analysisMs:21}]};
        const styleTotals=A.compactStyles(m);
        const t=A.moveTotals({...m,styleTotals,moves:m.moves.map(({why,...move})=>move)});
        check(t.w.promotions===1 && t.w.takes===1 && t.w.checks===1 && t.b.castle===1);
        check(t.w.changes===1 && t.w.loss===20 && t.b.ms===21);
    });
    test("Queue metadata captures the actual window and the waiting time", () => {
        const players=["a","b"].map(id=>({id,revision:1}));
        const pool=new Map([["a/1",{current:1400}],["b/1",{current:1460}]]);
        const pair=t=>A.queuePairs(players,new Set(),A.autoplayHistory([],"rapid"),pool,0,t,A.matchDefaults,"meta").pair;
        check(!pair(1));
        const meta=A.pairingInfo.get(pair(10001));
        check(meta.range===100 && meta.waitMs===10000);
    });
    test("Style matrix, upset and time data respect the selected sides", () => {
        const event=testEvent("round-robin",2);
        event.roster.forEach((s,i)=>s.personality=A.presets[i?"defensive":"aggressive"]);
        const m={...resultFor(event,A.tournamentFixture(event,0),"1-0"),moves:[],pairing:{waitMs:3000,range:100}};
        const changes=new Map([[m.id,{w:{before:1200,delta:20},b:{before:1400,delta:-20}}]]);
        const data=A.clubNumbers([m],changes,new Map([[m.id,[["w",m.white]]]]));
        check(data.records.upset.n===200 && data.totals.waits===3000);
        check(data.styles.size===1 && data.matrix.get(m.white.personality.preset).get(m.black.personality.preset).wins===1);
        check(A.clubNumbers([{...m,pairing:undefined}],changes).totals.waitSamples===0);
    });
    test("Nine tournament sheets count official games, preserve awards and omit unfinished payouts", () => {
        for (const format of ["round-robin","swiss","single-elimination","double-elimination","swiss-playoff"]) {
            const event={...testEvent(format,8),name:"Test",prize:{pool:1000,split:"winner"}};
            event.roster.forEach(s=>s.personality=A.presets.balanced);
            const {progress,results}=runEvent(event);
            results.forEach(m=>m.moves=[]);
            const before=A.eventReport(event,A.tournamentProgress(event,[]),new Map());
            check(!before.honors.length && !before.awards.length);
            const report=A.eventReport(event,progress,new Map());
            const sheets=A.eventSheets(event,report,new Map());
            check(sheets.length===9 && sheets[3][1].length===results.length+1);
            check(report.awards.reduce((s,r)=>s+r.earnings,0)===1000);
            check(report.honors.some(([k])=>k==="lab.mvp"));
            check(sheets.every(([title,rows])=>title.length<=31 && rows.every(r=>r.length===rows[0].length)));
        }
    });
    test("Legacy reviews survive upgrades and modern reviews validate at each depth",()=>{
        const record={status:"finished",initialFen:A.startFen,moves:[{uci:"e2e4"}]};
        const bestScore={kind:"cp",value:12,bound:null};
        const row={grade:"best",best:"e2e4",bestScore,playedScore:bestScore,depth:12,line:["e2e4"],lossCp:0,reason:"loss"};
        const old={methodVersion:1,depth:12,engineVersion:A.engineBuild,rows:[row]};
        check(A.same(A.checkedReview(old,record),old));
        for (const depth of [8,12,16]) {
            const review={...old,methodVersion:2,depth,rows:[{...row,depth,expected:1100,playedExpected:1100,alternative:600,grade:"great"}]};
            check(A.same(A.checkedReview(review,record),review));
            review.rows[0].depth=18;
            check(A.same(A.checkedReview(review,record),review));
            review.rows[0].expected=2001;
            expectError(()=>A.checkedReview(review,record),"error.data");
        }
    });
    test("WDL changes the grade only with comparable scores and respects forced moves",()=>{
        const loss={grade:"blunder",reason:"loss",lossCp:250};
        check(A.contextGrade(loss,{expected:1990,playedExpected:1980},false)==="good");
        check(A.contextGrade(loss,{expected:1800,playedExpected:1000},false)==="missed");
        check(A.contextGrade(loss,{},false)==="blunder");
        check(A.contextGrade(loss,{},true)==="forced");
        check(A.contextGrade(loss,{expected:1000,playedExpected:100},false)==="blunder");
    });
    test("Review fills a hole, deepens one move and keeps the original review unchanged",async()=>{
        const game=new Chess(), record={status:"finished",initialFen:A.startFen,
            moves:moves(game,"e2e4 e7e5").map(m=>({uci:A.uciMove(m),fen:m.after}))};
        const original=A.Stockfish, status=A.engineStatus, probe=A.probeIfNeeded, calls=[];
        try {
            A.engineStatus="ready";
            A.probeIfNeeded=async()=>{};
            A.Stockfish=class {
                options={};
                async init(){return {name:A.engineBuild};}
                async analyze({position,go}){
                    calls.push(go);
                    const bestmove=position.includes(" moves ")? "e7e5":"e2e4";
                    return {bestmove,rows:[{depth:Number(go.split(" ")[2]),pv:[bestmove],
                        score:{kind:"cp",value:5,bound:null},wdl:[200,650,150]}]};
                }
                close(){}
            };
            const run=(r,o)=>A.runGameReview(record,r,()=>{},new AbortController(),o);
            const first=await run(null,{depth:8});
            check(first.rows.length===2 && first.rows[0].expected===1050);
            first.rows[0]=null;
            const filled=await run(first,{});
            check(calls.length===3 && first.rows[0]===null && filled.rows[0].grade==="best");
            const deep=await run(filled,{only:1});
            check(calls.length===4 && deep.rows[1].depth===18 && filled.rows[1].depth===8);
            check(A.same(A.checkedReview(deep,record),deep));
            check((await run(deep,{restart:true,depth:16})).rows.every(r=>r.depth===16));
        } finally { A.Stockfish=original; A.engineStatus=status; A.probeIfNeeded=probe; }
    });
    test("The principal variation never supplies a score for a different move",()=>{
        const score={kind:"cp",value:80,bound:null};
        const move={uci:"e2e4",why:{selectedScore:null},info:{pv:["d2d4"],score}};
        check(A.playedScore(move)===null);
        move.info.pv[0]=move.uci;
        check(A.playedScore(move)===score);
        score.bound="upperbound";
        check(A.playedScore(move)===null);
    });
    async function run() {
        const list = document.getElementById("results"), summary = document.getElementById("summary");
        let passed = 0;
        for (const entry of tests) {
            const result = document.createElement("li");
            try { await entry.run(); passed++; result.textContent = "PASS " + entry.name; }
            catch (error) { result.textContent = "FAIL " + entry.name + " (" + error.message + ")"; }
            list.append(result);
        }
        summary.textContent = passed + " / " + tests.length + " passed";
        summary.dataset.passed = String(passed);
        summary.dataset.total = String(tests.length);
        document.getElementById("run-lab").disabled=false;
    }
    void run();
})(Arena);

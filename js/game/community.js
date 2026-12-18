(function(A) {
    "use strict";
    const styles=["aggressive","defensive","gambit","positional","tactical","king_hunter","balanced","simplifier"];
    const day=86400000;
    A.communityControl=()=>A.arenas.unlimited.controls.find(c=>c.id==="depth4");
    A.librarySide=(side,key)=>side && styles.includes(key) && A.same(side.personality,A.presets[key]) &&
        A.same(side.engine,{...A.defaults.engine,version:A.engineBuild});
    A.sampleFields=sample=>{
        const {opening,totals}=A.lines[sample];
        const style=({samples,changes,lossesCp,loss})=>({samples,changes,lossesCp,loss});
        return {sample,opening,compact:true,styleTotals:{w:style(totals.w),b:style(totals.b)}};
    };
    A.originLabel=m=>m.sample!=null ? "sim.library" : m.batch ? "sim.fresh" : "sim.live";
    A.originFilter=()=>A.simulation ? A.field("sim.origin",'<select name="origin">'+
        A.keyOption("","common.all","")+["library","fresh","live"].map(k=>A.keyOption("sim."+k,"sim."+k,"")).join("")+'</select>') : "";
    const iso=ms=>new Date(ms).toISOString();
    const alias=["Amber","Ivory","North","Onyx","Silver","Royal","Iron","Pine","Red","White","Blue","Grey","Jade","Black","Gold","Green"];
    const piece=["Fox","Rook","Knight","Bishop","Pawn","Lynx","Owl","Bear","Wolf","Hawk","King","Queen","Gale","Oak","Lake","Hill"];
    function player(i,when) {
        const name=alias[i%16]+piece[(i>>4)%16]+(1+(i>>8));
        const p=A.makePlayer(name,styles[(i+(i>>4))%styles.length]);
        p.createdAt=p.updatedAt=iso(when);
        p.avatar=A.avatars[(i*7)%A.avatars.length];
        p.color=A.profileColors[(i*5)%A.profileColors.length];
        return A.checkedPlayer(p);
    }
    function libraryMatch(white,black,cursors) {
        const pair=styles.indexOf(white.personality.preset)+8*styles.indexOf(black.personality.preset);
        const sample=pair+64*(cursors[pair]++%8);
        const {result,termination,length}=A.lines[sample];
        return {...A.sampleFields(sample),seed:"arena-"+sample,result,termination,moves:{length}};
    }
    // A real, untimed search on every ply. No fixed outcome or preassigned opening.
    async function play(engine,white,black,signal) {
        const seed=A.id(), game=new Chess(), positions=new Map([[A.positionKey(game),1]]);
        const moves=[], history=[];
        const profiles=A.searchProfiles(white,black), reset=!A.same(profiles.w,profiles.b);
        const runtime={threads:1,backend:"portable",hashMB:profiles.w.hashMB};
        await engine.configure(profiles.w,1,true);
        for (let ply=0;ply<A.maxPlies;ply++) {
            signal.throwIfAborted();
            const side=game.turn()==="w" ? white : black;
            if (reset && ply) await engine.configure(profiles[game.turn()],1,true);
            const request=A.goCommand(A.communityControl(),{timed:false},{},side.engine);
            const analysis=await engine.analyze({position:"position startpos"+(ply ? " moves "+history.join(" ") : ""),
                ...request,generation:ply,expected:Math.min(side.engine.multiPV,game.moves().length),timeout:30000});
            const why=A.selectMove(game,analysis,side.personality,seed,ply,positions,side.engine);
            const move=why && A.playUci(game,why.uci);
            if (!move) A.fail("error.move");
            history.push(why.uci);
            moves.push({uci:why.uci,san:move.san,color:move.color,why,clocks:{w:null,b:null}});
            const key=A.positionKey(game), n=(positions.get(key)||0)+1;
            positions.set(key,n);
            const end=A.endedPosition(game,n);
            if (end) {
                const styleTotals=A.compactStyles({moves});
                return {batch:true,seed,runtime,...end,compact:true,styleTotals,moves:moves.map(({why,...row})=>row)};
            }
        }
        A.fail("error.move");
    }
    const busy=db=>db.queues.some(q=>q.enabled) || db.tournaments.some(t=>t.phase==="running") ||
        A.currentMatches().some(m=>m.live || m.saving) || A.reviewActive();
    A.communityBusy=busy;
    A.buildCommunity=async (options,progress,signal)=>{
        const {players,games,days,cups,queues,size,live=false,fresh=false,useRoster=false}=options;
        const db=A.store.data;
        signal.throwIfAborted();
        if (!A.simulation || A.store.issue || busy(db)) A.fail("sim.busy");
        if (!A.integer(games,1,50000) || !A.integer(days,1,3650) || !A.integer(players,2,1024) ||
            !A.integer(cups,0,100) || !A.integer(queues,1,32) || !A.integer(size,2,32) ||
            db.queues.length+queues>A.maxQueues || db.tournaments.length+cups>1000 ||
            db.matches.length+games>50000 || cups*size*(size-1)/2+queues>games) A.fail("sim.bounds");
        if (!useRoster && db.players.length) A.fail("sim.existing");
        const end=Date.now()-1;
        const last=db.matches.reduce((at,m)=>Math.max(at,Date.parse(m.endedAt||m.startedAt)),0);
        const start=Math.max(end-days*day,last+1);
        if (end-start<games*2) A.fail("sim.period");
        const roster=useRoster ? db.players.filter(p=>!p.archived) : Array.from({length:players},(_,i)=>player(i,start));
        if (roster.length<2*queues || roster.length>1024 || (cups && size>roster.length)) A.fail("sim.bounds");
        if (!fresh && roster.some(p=>!A.librarySide(p,p.personality.preset))) A.fail("sim.custom");
        const arenaId="unlimited",control=A.communityControl();
        const sides=new Map(roster.map(p=>[p.id,A.snapshot(p)]));
        const ratings=A.getRatingIndex(db.matches), pool=ratings.pools[arenaId];
        const elo=side=>pool.get(A.ratingKey(side))?.current ?? 1500;
        const cursors=Array.from({length:64},()=>Math.floor(Math.random()*8));
        const tournaments=[], matches=[], groups=Array.from({length:queues},()=>[]);
        A.shuffleRoster([...roster]).forEach((p,i)=>groups[i%queues].push(p));
        const configs=groups.map((group,i)=>A.checkedQueue({...A.defaults.queue,id:A.id(),arenaId,tempo:control.id,
            name:"SIM · "+A.t("nav.queues")+" "+(db.queues.length+i+1),parallel:1,rest:0,enabled:live,
            playerIds:group.map(p=>p.id),matchmaking:{...A.matchDefaults,initial:250}}));
        const history=A.autoplayHistory(db.matches,arenaId);
        const batches=groups.map(()=>[]);
        const cupGames=size*(size-1)/2, ordinary=games-cups*cupGames;
        const instant=i=>Math.floor(start+(end-start)*i/games);
        let engine, q=0, next=0;
        const stop=()=>engine?.close();
        async function add(white,black,source) {
            signal.throwIfAborted();
            const i=matches.length;
            const played=fresh ? await play(engine,white,black,signal) : libraryMatch(white,black,cursors);
            const record={schemaVersion:A.schemaVersion,id:A.id(),initialFen:A.startFen,arenaId,control,white,black,
                status:"finished",rated:true,imported:false,engineVersion:A.engineBuild,finalClocks:{w:null,b:null},
                startedAt:iso(instant(i)),endedAt:iso(instant(i+1)-1),...source,...played};
            const pairKey=[white.playerId,black.playerId].sort().join("/");
            history.meetings.set(pairKey,(history.meetings.get(pairKey)||0)+1);
            matches.push(record);
            A.getRatingIndex([record],ratings);
            for (const [a,b,color] of [[white,black,"w"],[black,white,"b"]]) {
                const prev=history.form.get(a.playerId)||{games:0,balance:0};
                history.form.set(a.playerId,{games:prev.games+1,balance:prev.balance+(color==="w"?1:-1),
                    lastOpponent:b.playerId,lastColor:color});
                history.activity.set(a.playerId,instant(i+1)-1);
            }
            if (fresh || performance.now()>=next) {
                progress(matches.length);
                await new Promise(resolve=>setTimeout(resolve,0));
                next=performance.now()+14;
            }
        }
        try {
            if (fresh) {
                signal.throwIfAborted();
                engine=new A.Stockfish(false);
                signal.addEventListener("abort",stop,{once:true});
                const info=await engine.init();
                if (info.name!==A.engineBuild) A.fail("error.engineResponse");
                if (roster.some(p=>!A.same(p.engine,A.effectiveEngine(p.engine)))) A.fail("error.updateEngine");
            }
            for (let t=0;t<=cups;t++) {
                const until=Math.round(ordinary*(t+1)/(cups+1));
                while (q<until) {
                    const j=q++%queues, config=configs[j];
                    if (!batches[j].length) batches[j]=A.queuePairs(groups[j],new Set(),history,pool,0,instant(matches.length),
                        config.matchmaking,"",64).pairs;
                    const pair=batches[j].pop();
                    if (!pair) A.fail("sim.gap");
                    await add(sides.get(pair[0].id),sides.get(pair[1].id),{source:"autoplay",queueId:config.id,target50:false});
                }
                if (t===cups) break;
                batches.forEach(batch=>batch.length=0);
                const ranked=[...sides.values()].sort((a,b)=>elo(b)-elo(a));
                const from=Math.floor(Math.random()*(ranked.length-size+1));
                const entrants=ranked.slice(from,from+size);
                const cup=A.checkedTournament({id:A.id(),name:"SIM · "+A.t("nav.tournaments")+" "+(db.tournaments.length+t+1),
                    arenaId,control,format:"round-robin",createdAt:iso(instant(matches.length)),legs:1,parallel:1,
                    roster:entrants,startRatings:entrants.map(s=>Math.round(elo(s))),rated:true,phase:"finished",pauseReason:null,
                    prize:{pool:10000,split:"major"}});
                tournaments.push(cup);
                for (let fixture=0;fixture<cupGames;fixture++) {
                    const {white,black}=A.tournamentFixture(cup,fixture);
                    await add(white,black,{event:{tournamentId:cup.id,fixture}});
                }
            }
        } finally { signal.removeEventListener("abort",stop); stop(); }
        signal.throwIfAborted();
        return {players:useRoster?[]:roster,matches,tournaments,queues:configs};
    };
    A.generateCommunity=async (options,progress,signal)=>{
        const before=A.store.saved;
        const batch=await A.buildCommunity(options,progress,signal);
        await A.store.transact("import",db=>{
            signal.throwIfAborted();
            if (A.store.saved!==before || A.store.dirty || busy(db)) A.fail("error.conflict");
            for (const key of ["players","matches","queues","tournaments"]) db[key]=db[key].concat(batch[key]);
        });
        if (A.store.dirty) A.fail(A.store.issue);
    };
})(Arena);

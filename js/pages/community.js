(function(A) {
    "use strict";
    const tr=A.label;
    const scenarios={
        start:[32,32,7,4,4,4], mini:[32,500,7,1,1,8], league:[128,2500,30,2,2,8], club:[512,10000,90,4,4,8],
        portal:[1024,25000,180,12,8,16], stress:[1024,50000,365,24,8,16],
        day:[32,100,1,0,1,4], week:[128,700,7,1,2,8], month:[512,3000,30,4,4,8],
        year:[1024,36500,365,12,8,16]
    };
    const select=(name,choices)=>A.field("sim."+name,'<select name="'+name+'">'+
        choices.map(k=>A.keyOption(k,"sim."+k,choices[0])).join("")+'</select>');
    const changed=A.createSignal();
    const disk=()=>A.store.archive ? A.store.archive.blocks.reduce((n,b)=>n+b.size,0)+(A.store.archive.manifestSize||0) : A.store.saved?.length||0;
    let message="", failure="";
    const warn=e=>{ e.preventDefault(); e.returnValue=true; };
    function notify() {
        const node=document.querySelector("[data-sim-state]");
        if (node) {
            const job=A.generatorJob || A.store.data.pending;
            const notice=node.closest("#sim-notice");
            notice.hidden=!job && !A.simulation;
            notice.querySelector("strong").textContent=A.t(A.simulation?"sim.legacy":"sim.title");
            notice.querySelector('[data-t="sim.back"]').hidden=!A.simulation;
            node.textContent=job ? " · "+(A.generatorJob?"":A.t("sim.paused")+" ")+A.num(job.done)+" / "+A.num(job.options.games) : "";
        }
        changed.emit();
    }
    A.generatorStatus=notify;
    async function run(config) {
        if (A.generatorJob || (!config && !A.store.data.pending)) return;
        const start=A.store.data.pending?.done||0;
        const options=config || A.store.data.pending.options;
        const job=A.generatorJob={start,done:start,options,clock:performance.now(),bytes:disk(),workers:0};
        const controller=new AbortController();
        job.controller=controller;
        failure=message="";
        A.pauseRequested=false;
        window.addEventListener("beforeunload",warn);
        notify();
        try {
            await A.generateCommunity(config,(done,workers)=>{
                job.done=done;
                job.workers=workers;
                notify();
            },controller.signal);
            if (!A.store.data.pending) {
                const {games,cups,queues}=options;
                message=A.t("sim.done",{games:A.num(games),cups,queues});
                if (!options.fresh) message+=" "+A.t("sim.lines",{count:new Set(A.store.data.matches.slice(-games).map(m=>m.sample)).size});
            }
        } catch(error) {
            if (!controller.signal.aborted) failure=A.errorText(error);
        } finally {
            A.generatorJob=null;
            A.pauseRequested=false;
            window.removeEventListener("beforeunload",warn);
            notify();
        }
    }
    A.communityPanel=()=>{
        const existing=A.players().some(p=>!p.archived);
        return A.panel("sim.title",`<form id="community" class="stack">
            <p class="note">${tr("sim.intro")}</p>
            <fieldset class="stack fieldset">
            <div class="form-grid two">
                ${A.field("sim.scenario",'<select name="scenario">'+Object.keys(scenarios).concat("manual")
                    .map(k=>A.keyOption(k,"sim."+k,existing?"day":"start")).join("")+'</select>')}
                ${A.field("sim.method",'<select name="method">'+["fresh","library"].map(k=>A.keyOption(k,"sim."+k,"fresh")).join("")+'</select>')}
            </div>
            <p class="note" data-method></p>
            <h3>${tr("roster.plan")}</h3>
                <div class="form-grid three" data-plan>
                    ${A.numberField("games","stats.games",10000,1,50000)}
                    ${A.numberField("days","sim.days",90,1,3650)}
                    ${A.numberField("cups","nav.tournaments",4,0,100)}
                    ${A.numberField("size","sim.size",8,2,32)}
                    ${A.numberField("queues","nav.queues",4,1,32)}
                </div>
            <h3>${tr("roster.title")}</h3>
            <div class="form-grid two">
                ${A.field("roster.source",'<select name="source">'+["active","copy","new","mix"].map(k=>
                    A.keyOption(k,"roster."+k,existing?"active":"new")).join("")+'</select>')}
                ${A.numberField("players","roster.count",32,1,1024)}
            </div>
            <p class="note" data-source-hint></p>
            <div data-copy hidden>
                <label class="toggle"><input type="checkbox" name="allCopies">${tr("roster.all")}</label>
                <div class="copy-list" data-list></div>
            </div>
            <fieldset class="stack fieldset" data-create>
                <legend>${tr("roster.setup")}</legend>
                <div class="form-grid two">${A.field("bulk.prefix",'<input name="namePrefix" maxlength="35">')}
                    ${A.toggle("randomLook","sim.look",false)}</div>
                <fieldset class="stack fieldset" data-personal>
                    ${A.field("common.style",'<select name="playstyle">'+A.keyOption("mixed","bulk.mixed","mixed")+A.keyOption("weighted","sim.styleMix","mixed")+A.styleOptions("mixed",false,!!A.store)+'</select>')}
                    <div data-style-mix hidden class="form-grid three">${A.simStyles.map((k,i)=>A.numberField("mix"+i,"style."+k,1,0,100)).join("")}</div>
                    ${A.distributionFields()}
                    <p class="note" data-strength-help></p>
                    <details class="info"><summary>${tr("prefs.engine")}</summary><div class="details-body">
                        ${A.engineFields(A.effectiveEngine(A.defaults.engine))}
                        ${A.note("guide.engineText")}</div></details>
                </fieldset>
            </fieldset>
            <details class="info" data-advanced><summary>${tr("ui.advanced")}</summary><div class="details-body stack">
                <div class="form-grid two">
                    ${select("calendar",["flat","evening","weekend","season","hours"])}
                    ${select("pairMode",["standard","ranked","target","customGap"])}
                    ${A.numberField("fromHour","sim.fromHour",17,0,23)}
                    ${A.numberField("toHour","sim.toHour",23,1,24)}
                    ${A.numberField("gap","club.maximum",150,1,1000)}
                </div>
                <p class="note" data-target hidden>${tr("tip.club.target50")}</p>
                <fieldset class="fieldset stack" data-fresh>
                    <legend>${tr("sim.fresh")}</legend>
                    <div class="form-grid two">${select("power",["balanced","eco","fast"])}
                    ${select("tempo",["depth4","depth3","depth6","depth9","depth12","depth80"])}</div>
                    ${A.note("sim.limits")}
                </fieldset>
                ${A.note("guide.pairing")}
                ${A.toggle("live","sim.autoplay",false)}
                ${A.note("sim.rules")}
            </div></details>
            <h3>${tr("roster.summary")}</h3><div data-estimate></div>
            <div class="actions"><button type="submit" class="btn primary">${A.icon("play")}${tr("sim.create")}</button>
                </div>
            </fieldset>
            <div data-working hidden class="stack">
                <progress data-aria="sim.generator"></progress><div data-speed></div>
                <div class="actions" data-running>${A.btn("battle.pause","sim-pause","","pause")}${A.btn("sim.stop","sim-stop")}</div>
                <div class="actions" data-paused>${A.btn("battle.resume","sim-resume","primary","play")}${A.btn("sim.keep","sim-keep")}${A.btn("sim.discard","sim-discard","danger")}</div>
            </div>
            <p role="status" data-progress></p>
            <p class="inline-error" data-error role="alert" hidden></p>
            <div class="actions" data-done hidden>${A.linkBtn("nav.statistics","#statistics","primary","chart")}
                ${A.linkBtn("nav.tournaments","#tournaments")}${A.linkBtn("nav.queues","#queues")}
                ${A.btn("sim.more","sim-more")}</div>
            ${A.simulation ? "" : '<a href="?club=sim#settings/tools">'+tr("sim.open")+'</a>'}
        </form>`,{icon:"people"});
    };
    A.bindCommunity=root=>{
        const form=root.querySelector("#community");
        if (!form) return;
        const el=s=>form.querySelector(s), f=form.elements, keys=["players","games","days","cups","queues","size"];
        const active=A.players().filter(p=>!p.archived);
        for (const k of ["active","mix"]) f.source.querySelector('[value="'+k+'"]').disabled=!active.length;
        let main=null;
        const list=el("[data-list]");
        const chosen=()=>main?.filter((p,i)=>list.children[i].firstElementChild.checked) || [];
        async function loadMain() {
            main=[];
            el("[data-list]").textContent=A.t("roster.loading");
            try {
                main=A.simulation ? await A.mainClubPlayers() : active;
                el("[data-list]").innerHTML=main.map(p=>`<label class="toggle"><input type="checkbox" checked>${A.escape(p.name)}</label>`).join("") || A.txt("roster.empty");
                f.allCopies.checked=!!main.length;
            } catch { el("[data-list]").textContent=A.t("roster.failed"); }
            update();
        }
        A.bindEngineFields(form);
        const opts=()=>({...Object.fromEntries(keys.map(k=>[k,Number(f[k].value)])),
            live:f.live.checked,fresh:f.method.value==="fresh",source:f.source.value,
            power:f.power.value,calendar:f.calendar.value,fromHour:+f.fromHour.value,toHour:+f.toHour.value,
            tempo:f.tempo.value,prefix:f.namePrefix?.value.trim(),randomLook:f.randomLook?.checked});
        function config() {
            const o=opts();
            if (o.source==="copy") {
                o.copies=chosen();
                if (o.copies.length<2) A.fail("sim.pick");
                o.players=o.copies.length;
            } else if (o.source==="active") o.players=active.length;
            else if (o.source==="mix") o.players+=active.length;
            if (o.players>1024 || o.players<2*o.queues || (o.cups && o.size>o.players)) A.fail("sim.bounds");
            if (o.calendar==="hours" && o.fromHour>=o.toHour) A.fail("sim.hourError");
            const mode=f.pairMode.value, maximum=mode==="standard"?250:mode==="customGap"?+f.gap.value:100;
            o.matchmaking={target50:mode==="target",initial:maximum,maximum};
            if (o.fresh && ["mix","new"].includes(o.source)) {
                o.style=f.playstyle.value;
                if (o.style==="weighted") {
                    o.mix=A.simStyles.map((_,i)=>+f["mix"+i].value);
                    if (!o.mix.some(Boolean)) A.fail("dist.invalid");
                }
                o.distribution=A.distribution(form,A.engineFromForm(form,A.defaults.engine));
                if (o.tempo==="depth80" && o.distribution.engine.searchMode==="clock") A.fail("sim.manualLimit");
            }
            return o;
        }
        function show(field,active) {
            field.disabled=!active;
            field.closest("label").hidden=!active;
        }
        function update() {
            const {games,days,cups,queues,size,fresh,source}=opts();
            const create=source==="new" || source==="mix", copy=source==="copy";
            const old=source==="active" || source==="mix" ? active.length : 0;
            const copies=copy ? chosen() : [];
            const count=copy ? copies.length : create ? Number(f.players.value) : 0;
            const players=count+old;
            show(f.players,create);
            el("[data-copy]").hidden=!copy;
            if (copy && !main) loadMain();
            if (copy && main.length) {
                f.allCopies.checked=count===main.length;
                f.allCopies.indeterminate=count>0 && count<main.length;
            }
            el("[data-create]").hidden=el("[data-create]").disabled=!create;
            el("[data-personal]").hidden=el("[data-personal]").disabled=!fresh;
            el("[data-source-hint]").textContent=A.t("roster."+source+"Hint",{count:active.length})+" "+(fresh?"":A.t("sim.custom"));
            el("[data-strength-help]").textContent=A.t("guide."+f.strengthType.value);
            show(f.size,!!cups);
            show(f.fromHour,f.calendar.value==="hours");
            show(f.toHour,f.calendar.value==="hours");
            show(f.gap,f.pairMode.value==="customGap");
            el("[data-target]").hidden=f.pairMode.value!=="target";
            el("[data-fresh]").disabled=el("[data-fresh]").hidden=!fresh;
            if (f.playstyle) {
                const box=el("[data-style-mix]");
                box.hidden=f.playstyle.value!=="weighted";
                box.querySelectorAll("input").forEach(x=>x.disabled=box.hidden);
            }
            el("[data-method]").textContent=A.t(fresh?"sim.freshHint":"sim.fastHint");
            const cost=games*(fresh?({eco:550,standard:2600,full:18000}[A.store.data.settings.detail]):215)+players*260+cups*size*130;
            const strength=f.strengthType.value;
            const rows=[["roster.existing",old],[copy?"roster.copied":"roster.count",count],["roster.total",players]];
            if (create && fresh) rows.push(["bulk.strength",A.t("dist."+strength)+
                (["elo","skill","bell"].includes(strength) ? " · "+f.lowestSkill.value+"–"+f.highestSkill.value :
                 strength==="fixed" ? " · "+A.strength(A.engineFromForm(form,A.defaults.engine)) : "")]);
            rows.push(["stats.games",games],["roster.fixtures",cups*size*(size-1)/2],["nav.tournaments",cups],
                ["nav.queues",queues],["sim.days",days],["sim.method",A.t(fresh?"sim.fresh":"sim.library")],
                ["roster.space",A.num(cost/1048576,2)+" MiB"]);
            const minimum=Math.max(2*queues,cups ? size : 0);
            const incompatible=!fresh && (copy ? copies : create && !old ? [] : active).some(p=>!A.librarySide(p,p.personality.preset));
            const warning=incompatible ? A.t("roster.incompatible") : players>1024 ? A.t("roster.cap") :
                players<minimum ? A.t("roster.need",{count:minimum}) : "";
            el("[data-estimate]").innerHTML=A.detailList(rows)+(warning ? `<p class="note warn">${A.escape(warning)}</p>` : "");
            el('[type="submit"]').disabled=!!warning;
        }
        function apply() {
            const values=scenarios[f.scenario.value];
            if (values) keys.forEach((k,i)=>f[k].value=values[i]);
            else el("details[data-advanced]").open=true;
            update();
        }
        function render() {
            const job=A.generatorJob, pending=A.store.data.pending, state=job||pending;
            const done=!!message && !state;
            el("fieldset").hidden=!!state || done;
            el("fieldset").disabled=!!state || done;
            el("[data-working]").hidden=!state;
            el("[data-running]").hidden=!job;
            el("[data-paused]").hidden=!!job;
            el("[data-done]").hidden=!done;
            const status=el("[data-progress]");
            status.textContent=message;
            A.formError(form,failure);
            if (!state) return;
            const n=state.done, max=state.options.games, saved=pending?.done ?? 0;
            const bar=el("progress");
            bar.max=max; bar.value=n;
            status.textContent=A.t("sim.progress",{n:A.num(n),max:A.num(max),saved:A.num(saved),pct:A.percent(n/max)});
            const rate=job ? (n-job.start)*1000/Math.max(1,performance.now()-job.clock) : 0;
            const remaining=Math.ceil((max-n)/rate);
            const eta=rate ? Math.floor(remaining/3600)+"h "+Math.floor(remaining/60%60)+"m "+remaining%60+"s" : "…";
            const bytes=job && saved>job.start ? (disk()-job.bytes)*(max-job.start)/(saved-job.start) : 0;
            el("[data-speed]").textContent=!job ? A.t("sim.paused") : n===max || A.pauseRequested ? A.t("sim.saving") :
                A.t("sim.speed",{rate:A.num(rate,2),workers:state.options.fresh ? job.workers : "SIM",eta,
                    size:bytes>0?A.num(bytes/1048576,2):"…"});
        }
        form.oninput=e=>{
            if (e.target===f.allCopies) for (const input of form.querySelectorAll("[data-list] input")) input.checked=f.allCopies.checked;
            if (e.target===f.scenario) return apply();
            if (keys.includes(e.target.name)) f.scenario.value="manual";
            update();
        };
        form.onsubmit=e=>{
            e.preventDefault();
            if (A.generatorJob || el("fieldset").hidden) return;
            try { run(config()); } catch(error) { A.formError(form,A.errorText(error)); }
        };
        A.onAction(form,async action=>{
            try {
                if (action==="sim-more") { message=""; A.refreshRoute(); }
                if (action==="sim-pause") { A.pauseRequested=true; render(); }
                if (action==="sim-stop") A.generatorJob?.controller.abort();
                if (action==="sim-resume") run(null);
                if (["sim-keep","sim-discard"].includes(action)) {
                    const discard=action==="sim-discard";
                    if (discard && !await A.confirm("sim.confirm")) return;
                    await A.finishCommunity(discard);
                    failure=message="";
                    A.refreshRoute();
                }
            } catch(error) { A.formError(form,A.errorText(error)); }
        });
        apply();
        render();
        return {destroy:changed.on(render),update(){update();render();}};
    };
})(Arena);

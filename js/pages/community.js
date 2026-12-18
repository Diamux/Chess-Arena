(function(A) {
    "use strict";
    const tr=A.label;
    const scenarios={
        start:[32,32,7,4,4,4], mini:[32,500,7,1,1,8], league:[128,2500,30,2,2,8], club:[512,10000,90,4,4,8],
        portal:[1024,25000,180,12,8,16], stress:[1024,50000,365,24,8,16],
        day:[32,100,1,0,1,4], week:[128,700,7,1,2,8], month:[512,3000,30,4,4,8],
        year:[1024,36500,365,12,8,16]
    };
    A.communityPanel=()=>{
        if (!A.simulation) return A.panel("sim.title",`<div class="stack">${A.note("sim.intro")}
            <div class="actions">${A.linkBtn("sim.open","?club=sim#settings","primary","people")}</div></div>`,{icon:"people"});
        const existing=!!A.players().length;
        return A.panel("sim.title",`<form id="community" class="stack">
            <fieldset class="stack fieldset">
            <div class="form-grid two">
                ${A.field("sim.scenario",'<select name="scenario">'+Object.keys(scenarios).concat("manual")
                    .map(k=>A.keyOption(k,"sim."+k,existing?"day":"start")).join("")+'</select>')}
                ${A.field("sim.method",'<select name="method">'+["fresh","library"].map(k=>A.keyOption(k,"sim."+k,"fresh")).join("")+'</select>')}
            </div>
            <p class="note" data-method></p>
            <details class="info"><summary>${tr("ui.advanced")}</summary><div class="details-body stack">
                <div class="form-grid three">
                    ${A.numberField("players","nav.players",512,2,1024)}
                    ${A.numberField("games","stats.games",10000,1,50000)}
                    ${A.numberField("days","sim.days",90,1,3650)}
                    ${A.numberField("cups","nav.tournaments",4,0,100)}
                    ${A.numberField("size","sim.size",8,2,32)}
                    ${A.numberField("queues","nav.queues",4,1,32)}
                </div>
                ${A.toggle("live","sim.autoplay",false)}
                ${A.note("sim.rules")}
            </div></details>
            <p data-estimate></p>
            <div class="actions"><button type="submit" class="btn primary">${A.icon("play")}${tr(existing?"sim.extend":"sim.create")}</button>
                ${A.linkBtn("sim.back","index.html#settings")}</div>
            </fieldset>
            <div class="actions" data-working hidden><progress></progress>${A.btn("common.cancel","sim-stop")}</div>
            <p role="status" data-progress></p>
            <p class="inline-error" data-error role="alert" hidden></p>
            <div class="actions" data-done hidden>${A.linkBtn("nav.statistics","#statistics","primary","chart")}
                ${A.linkBtn("nav.tournaments","#tournaments")}${A.linkBtn("nav.queues","#queues")}
                ${A.btn("sim.more","sim-more")}${A.linkBtn("sim.back","index.html#settings")}</div>
        </form>`,{icon:"people"});
    };
    A.bindCommunity=root=>{
        const form=root.querySelector("#community");
        if (!form) return;
        const el=s=>form.querySelector(s), f=form.elements, keys=["players","games","days","cups","queues","size"];
        const existing=!!A.players().length;
        const opts=()=>({...Object.fromEntries(keys.map(k=>[k,Number(f[k].value)])),
            live:f.live.checked,fresh:f.method.value==="fresh",useRoster:existing});
        let job;
        const leaving=e=>{ e.preventDefault(); e.returnValue=true; };
        function lock(active) {
            el("fieldset").disabled=active;
            for (const section of root.children) if (!section.contains(form)) section.inert=active;
            for (const button of document.querySelectorAll("[data-lang]")) button.disabled=active;
            if (active) window.addEventListener("beforeunload",leaving);
            else window.removeEventListener("beforeunload",leaving);
        }
        function update() {
            if (existing) { f.players.value=A.players().filter(p=>!p.archived).length; f.players.disabled=true; }
            const {players,games,days,cups,queues,size,fresh}=opts();
            f.size.disabled=!cups;
            el("[data-method]").textContent=A.t(fresh?"sim.freshHint":"sim.fastHint");
            const cost=games*(fresh?1500:215)+players*260+cups*size*130;
            el("[data-estimate]").textContent=A.t("sim.estimate",{players,games:A.num(games),days,cups,queues,
                fixtures:cups*size*(size-1)/2,mb:A.num(cost/1048576,2)});
        }
        function apply() {
            const values=scenarios[f.scenario.value];
            if (values) keys.forEach((k,i)=>f[k].value=values[i]);
            else el("details").open=true;
            update();
        }
        form.oninput=e=>{
            if (e.target===f.scenario) return apply();
            if (keys.includes(e.target.name)) f.scenario.value="manual";
            update();
        };
        el("[data-action=sim-more]").onclick=()=>A.refreshRoute();
        el("[data-action=sim-stop]").onclick=()=>job?.abort();
        form.onsubmit=async e=>{
            e.preventDefault();
            if (job || el("fieldset").hidden) return;
            const config=opts(), bar=el("progress");
            job=new AbortController();
            lock(true);
            el("[data-working]").hidden=false;
            el("[data-done]").hidden=true;
            A.formError(form,null);
            const status=el("[data-progress]");
            bar.max=config.games;
            const tick=n=>{
                bar.value=n;
                el("[data-action=sim-stop]").disabled=n===config.games;
                status.textContent=n===config.games ? A.t("sim.saving") : A.num(n)+" / "+A.num(config.games);
            };
            tick(0);
            try {
                await A.generateCommunity(config,tick,job.signal);
                const rows=A.store.data.matches.slice(-config.games);
                const count=new Set(rows.map(m=>m.sample)).size;
                status.textContent=A.t("sim.done",{games:A.num(rows.length),cups:config.cups,queues:config.queues})+
                    (config.fresh?"":" "+A.t("sim.lines",{count}));
                el("[data-done]").hidden=false;
                el("fieldset").hidden=true;
            } catch(error) {
                status.textContent="";
                A.formError(form,job.signal.aborted?"sim.cancelled":A.errorText(error));
            } finally {
                el("[data-working]").hidden=true;
                if (root.isConnected) lock(false);
                job=null;
            }
        };
        apply();
        return {destroy(){ if (job) { job.abort(); lock(false); } },update};
    };
})(Arena);

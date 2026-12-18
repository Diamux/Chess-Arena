"use strict";
const frame=document.querySelector("iframe"), start=document.querySelector("#start");
const width=document.querySelector("#width"), results=document.querySelector("#results");
width.onchange=()=>frame.width=width.value;
const paint=()=>new Promise(resolve=>setTimeout(resolve,60));
async function openPage(path) {
    await new Promise(resolve=>{ frame.onload=resolve; frame.src="../index.html"+path; });
    const w=frame.contentWindow;
    for (let i=0;i<180 && !w.Arena?.currentRoute?.();i++) await paint();
    if (!w.Arena?.currentRoute?.()) throw Error("Page did not initialize: "+path);
    return w;
}
start.onclick=async()=>{
    start.disabled=true;
    let passed=0, failed=0;
    results.textContent="";
    function check(ok,label) {
        if (ok) passed++;
        else { failed++; results.textContent+="\nFAIL "+label; }
    }
    try {
        for (const simulation of [false,true]) {
            const w=await openPage(simulation?"?club=sim#settings/tools":"#home");
            const d=w.document, A=w.Arena;
            if (simulation) A.mainClubPlayers=async()=>[A.makePlayer("Example A"),A.makePlayer("Example B")];
            check(A.version==="2.17.0","asset version");
            for (const lang of ["en","pl"]) {
                A.i18n.setLanguage(lang);
                for (const path of simulation ? ["settings/tools"] :
                    ["home","settings/general","settings/appearance","settings/engine","settings/data","help/privacy","help/changes"]) {
                    w.location.hash=path;
                    await paint();
                    const find=selector=>d.querySelector(selector);
                    check(A.currentRoute().page===path.split("/")[0] && find("main h1"),path);
                    if (path.startsWith("settings")) check(d.querySelectorAll(".settings-tabs a").length===4,"settings tabs");
                    if (path==="settings/appearance") {
                        const season=find('[name="season"]');
                        season.value="winter";
                        season.dispatchEvent(new w.Event("input",{bubbles:true}));
                        check(find(".theme-preview").dataset.season==="winter","winter preview");
                        check(!find("[data-unsaved]").hidden,"dirty settings");
                        find('[data-action="undo-settings"]').click();
                        await paint();
                        check(find("[data-unsaved]").hidden,"revert settings");
                    }
                    if (path==="help/changes") {
                        find('[data-action="expand"]').click();
                        check(d.querySelectorAll(".release[open]").length===9,"expand releases");
                    }
                    if (simulation) {
                        const f=find("#community").elements;
                        const set=(field,value)=>{
                            field.value=value;
                            field.dispatchEvent(new w.Event("input",{bubbles:true}));
                        };
                        set(f.source,"copy");
                        await paint();
                        check(d.querySelectorAll("[data-list] input:checked").length===2,"copy selection");
                        f.allCopies.click();
                        check(find('#community [type="submit"]').disabled,"reject empty selection");
                        f.allCopies.click();
                        if (!f.source.querySelector('[value="mix"]').disabled) {
                            set(f.source,"mix");
                            set(f.players,1024);
                            check(find('#community [type="submit"]').disabled,"reject oversized roster");
                        }
                        set(f.source,"new");
                        set(f.players,32);
                        set(f.method,"library");
                        check(find("[data-personal]").disabled,"library disables custom profiles");
                        set(f.method,"fresh");
                        set(f.strengthType,"skill");
                        check(!find("[data-range]").hidden && f.lowestSkill.value==="1" && f.highestSkill.value==="20","skill range");
                        check(find("[data-estimate]").textContent.includes("1–20"),"summary");
                    }
                    for (const px of [1366,768,390,320]) {
                        frame.width=px;
                        await paint();
                        const overflow=d.documentElement.scrollWidth-d.documentElement.clientWidth;
                        const clipped=[...d.querySelectorAll("main .panel, main input, main select, main button, .mast-tools")].filter(el=>el.getBoundingClientRect().right>w.innerWidth+1);
                        check(overflow<=1 && !clipped.length,[lang,path,px,overflow,...clipped.map(el=>el.name||el.className)].join(" "));
                    }
                }
            }
        }
    } catch (e) { check(false,e.stack||e.message); }
    finally {
        results.textContent+="\n"+passed+" passed, "+failed+" failed";
        width.onchange();
        start.disabled=false;
    }
};

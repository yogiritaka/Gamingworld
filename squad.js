// Find a Squad — only initialized on individual game channels.
(() => {
  const root = document.getElementById("gwSquads");
  if (!root) return;
  document.getElementById("viewSquads").onclick = () => root.showModal();
  document.getElementById("closeSquads").onclick = () => root.close();
  root.addEventListener("click", e => { if (e.target === root) { const r = root.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) root.close(); } });
  const game = (new URLSearchParams(location.search).get("game") || "").trim();
  const status = root.querySelector("#squadStatus");
  const list = root.querySelector("#squadList");
  const form = root.querySelector("#squadForm");
  const toggle = root.querySelector("#squadToggle");
  let user = null;
  const say = s => { status.textContent = s; };
  const field = name => form.elements.namedItem(name).value.trim();
  async function requests() {
    let area = document.getElementById("squadRequests");
    if (!area) {
      area = document.createElement("section");
      area.id = "squadRequests";
      list.before(area);
    }
    area.replaceChildren();
    if (!user) return;
    const {data,error} = await sbClient.from("squad_requests").select("id,squad_id,requester_id,status,squad_posts!inner(user_id,game)").eq("squad_posts.user_id",user.id).eq("squad_posts.game",game).eq("status","pending");
    if(error) { area.textContent="Join requests unavailable. Run squad-requests-setup.sql."; return; }
    if(!data.length) return;
    const h=document.createElement("h3"); h.textContent="Incoming join requests"; area.append(h);
    for(const q of data) {
      const line=document.createElement("p"); line.textContent="Player "+q.requester_id.slice(0,8)+" · Squad #"+q.squad_id+" ";
      for(const [label,status] of [["Accept","accepted"],["Reject","rejected"]]) {
        const b=document.createElement("button"); b.type="button"; b.textContent=label;
        b.onclick=async()=>{ b.disabled=true; const {error}=await sbClient.from("squad_requests").update({status}).eq("id",q.id); if(error){say(error.message); b.disabled=false;} else await requests(); };
        line.append(b);
      }
      area.append(line);
    }
  }
  async function load() {
    const {data,error} = await sbClient.from("squad_posts").select("*")
      .eq("game",game).order("created_at",{ascending:false}).limit(50);
    if(error) { say("Squads could not load. Check the squad database setup."); return; }
    await requests();
    let mine = root.querySelector("#mySquadRequests");
    if (!mine) { mine=document.createElement("section"); mine.id="mySquadRequests"; list.before(mine); }
    mine.replaceChildren();
    if(user) {
      const {data: rows,error: err}=await sbClient.from("squad_requests").select("status,squad_posts!inner(id,game,username,user_id)").eq("requester_id",user.id).eq("squad_posts.game",game);
      if(err) mine.textContent="Could not load your request statuses.";
      else if(rows.length) {
        const h=document.createElement("h3"); h.textContent="My join requests"; mine.append(h);
        for(const q of rows) { const p=document.createElement("p"); p.textContent=q.squad_posts.username+" · "+q.status+" "; if(q.status==="accepted") { const link=document.createElement("a"); link.href="chat.html?user="+encodeURIComponent(q.squad_posts.user_id); link.textContent="Message squad leader"; p.append(link); } mine.append(p); }
      }
    }
    list.replaceChildren();
    say(data.length ? "" : "No squads yet. Be the first to post!");
    for(const p of data) {
      const card = document.createElement("article");
      card.className = "gw-squad-card";
      const heading = document.createElement("strong");
      heading.textContent = p.username + " · " + p.slots + " player(s) needed";
      card.append(heading);
      const info = document.createElement("p");
      info.textContent = p.rank + " · " + p.language + " · " + p.availability;
      card.append(info);
      if(p.note) { const note = document.createElement("p"); note.textContent=p.note; card.append(note); }
      const action = document.createElement("button");
      action.type="button";
      if(user && p.user_id === user.id) {
        action.textContent="Delete my squad";
        action.onclick=async () => {
          if(!confirm("Delete this squad post?")) return;
          const {error}=await sbClient.from("squad_posts").delete().eq("id",p.id).eq("user_id",user.id);
          if(error) say(error.message); else await load();
        };
      } else {
        action.textContent="View gamer";
        action.onclick=() => { location.href="gamer-profile.html?user="+encodeURIComponent(p.user_id); };
      }
      card.append(action);
      const capacity=document.createElement("p");
      capacity.textContent="Checking available slots…";
      card.append(capacity);
      let remaining=null;
      try {
        const result=await sbClient.rpc("squad_slots_remaining",{target:p.id});
        if(result.error || result.data===null) throw new Error("Unavailable");
        remaining=result.data;
        capacity.textContent=remaining===0?"Squad full":remaining+" slot(s) remaining";
      } catch(e) { capacity.textContent="Slot count unavailable"; }
      if(user && p.user_id !== user.id && remaining !== 0) {
        const join=document.createElement("button"); join.type="button"; join.textContent="Request to Join";
        join.onclick=async()=>{
          join.disabled=true;
          const {error}=await sbClient.from("squad_requests").insert({squad_id:p.id,requester_id:user.id});
          if(error){say(error.code==="23505"?"You already requested to join this squad.":error.message); join.disabled=false;}
          else {join.textContent="Request sent";}
        };
        card.append(join);
      }
      card.dataset.squadId=String(p.id);
      list.append(card);
    }
  }
  async function init() {
    if(!game || game.length>100) { say("Select a game channel first."); return; }
    const {data} = await sbClient.auth.getSession();
    user=data.session?.user || null;
    toggle.onclick=() => {
      if(!user) { say("Log in to GamingWorld to post a squad."); return; }
      form.hidden=!form.hidden;
    };
    form.onsubmit=async e => {
      e.preventDefault();
      if(!user) return;
      const submit=form.querySelector('[type="submit"]');
      submit.disabled=true;
      try {
        const {data:profile}=await sbClient.from("profiles").select("username").eq("id",user.id).maybeSingle();
        const {error}=await sbClient.from("squad_posts").insert({
          user_id:user.id, game, username:(profile?.username || "Gamer").slice(0,80),
          rank:field("rank"), language:field("language"), availability:field("availability"),
          slots:Number(field("slots")), note:field("note")
        });
        if(error) { say(error.message); return; }
        form.reset(); form.hidden=true; await load();
      } finally { submit.disabled=false; }
    };
    await load();
    const target=new URLSearchParams(location.search).get("squad");
    if(target) {
      root.showModal();
      const card=Array.from(list.children).find(el=>el.dataset.squadId===target);
      if(card) { card.style.outline="2px solid #bd50ff"; card.scrollIntoView({block:"center"}); }
      else say("This squad is no longer available in the current list.");
    }
  }
  init().catch(() => say("Could not load squads. Please try again."));
})();

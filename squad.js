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
  async function load() {
    const {data,error} = await sbClient.from("squad_posts").select("*")
      .eq("game",game).order("created_at",{ascending:false}).limit(50);
    if(error) { say("Squads could not load. Check the squad database setup."); return; }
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
        action.onclick=() => { location.href="gamer-profile.html?id="+encodeURIComponent(p.user_id); };
      }
      card.append(action);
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
  }
  init().catch(() => say("Could not load squads. Please try again."));
})();

// Squad activity in the notification center
(async () => {
  const parent=document.getElementById("notificationsList");
  if(!parent) return;
  const section=document.createElement("section");
  section.className="notification-section";
  const title=document.createElement("h3"); title.textContent="🎮 Squad activity";
  const body=document.createElement("div"); section.append(title,body); parent.prepend(section);
  try {
    const {data:{session},error:authError}=await sbClient.auth.getSession();
    if(authError || !session){body.textContent="Log in to see squad activity.";return;}
    const uid=session.user.id;
    const {data:incoming,error:e1}=await sbClient.from("squad_requests").select("id,requester_id,status,squad_posts!inner(id,user_id,game,username)").eq("squad_posts.user_id",uid).eq("status","pending");
    const {data:outgoing,error:e2}=await sbClient.from("squad_requests").select("id,status,squad_posts!inner(id,game,username)").eq("requester_id",uid).in("status",["accepted","rejected"]);
    if(e1||e2) throw new Error("Squad activity unavailable. Check the squad request database setup.");
    body.replaceChildren();
    for(const q of incoming) {
      const p=document.createElement("p"); p.textContent="New join request for "+q.squad_posts.game+" squad. ";
      const a=document.createElement("a"); a.href="channel.html?game="+encodeURIComponent(q.squad_posts.game)+"&squad="+encodeURIComponent(q.squad_posts.id); a.textContent="View requested squad"; p.append(a); body.append(p);
    }
    for(const q of outgoing) {
      const p=document.createElement("p"); p.textContent="Your request to join "+q.squad_posts.username+"'s "+q.squad_posts.game+" squad was "+q.status+".";
      body.append(p);
    }
    if(!incoming.length&&!outgoing.length) body.textContent="No squad activity yet.";
  } catch(e){body.textContent=e.message;}
})();

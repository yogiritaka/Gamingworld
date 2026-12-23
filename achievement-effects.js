/* GamingWorld homepage achievement activity and personal unlock celebration */
(() => {
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const badgeRules = [
    {key:"first",icon:"🎯",name:"First Challenge",detail:"Completed a first weekly challenge",test:(n,p)=>n>=1},
    {key:"regular",icon:"⚔️",name:"Challenge Regular",detail:"Completed 5 weekly challenges",test:(n,p)=>n>=5},
    {key:"veteran",icon:"🏅",name:"Challenge Veteran",detail:"Completed 10 weekly challenges",test:(n,p)=>n>=10},
    {key:"star",icon:"⭐",name:"Rising Star",detail:"Earned 100 ranking points",test:(n,p)=>p>=100},
    {key:"elite",icon:"💎",name:"Elite Gamer",detail:"Earned 500 ranking points",test:(n,p)=>p>=500},
    {key:"legend",icon:"👑",name:"Legend",detail:"Earned 1,000 ranking points",test:(n,p)=>p>=1000}
  ];
  function celebrate(badge) {
    if(document.getElementById("gwAchievementUnlock")) return;
    const modal=document.createElement("div");
    modal.id="gwAchievementUnlock"; modal.className="gw-achievement-unlock"; modal.setAttribute("role","dialog"); modal.setAttribute("aria-modal","true"); modal.setAttribute("aria-label","Achievement unlocked");
    modal.innerHTML='<div class="gw-achievement-unlock-card"><div class="unlock-icon">'+badge.icon+'</div><span>ACHIEVEMENT UNLOCKED</span><h2>'+escapeHtml(badge.name)+'</h2><p>'+escapeHtml(badge.detail)+'</p><button type="button">Awesome!</button></div>';
    modal.querySelector("button").addEventListener("click",()=>modal.remove());
    modal.addEventListener("click",e=>{if(e.target===modal)modal.remove()});
    document.body.appendChild(modal);
  }
  async function loadHomepageAchievements(){
    const recent=document.getElementById("gwRecentAchievements"), top=document.getElementById("gwTopAchievers");
    if(!recent||!top||!window.supabase) return;
    try{
      const [entriesRes,leadersRes]=await Promise.all([
        sbClient.from("challenge_entries").select("user_id,posted_at,points_awarded").eq("status","approved").order("posted_at",{ascending:false}).limit(5),
        sbClient.from("challenge_leaderboard").select("user_id,rank,points").order("rank",{ascending:true}).limit(5)
      ]);
      const ids=[...new Set([...(entriesRes.data||[]).map(x=>x.user_id),...(leadersRes.data||[]).map(x=>x.user_id)].filter(Boolean))];
      const profileRes=ids.length?await sbClient.from("profiles").select("id,username").in("id",ids):{data:[]};
      const names=new Map((profileRes.data||[]).map(p=>[p.id,p.username||"Gamer"]));
      if(entriesRes.error) throw entriesRes.error;
      if(entriesRes.data?.length){
        recent.innerHTML=entriesRes.data.map(entry=>'<div class="gw-home-achievement-row"><span class="gw-home-achievement-icon">🏅</span><div><strong>'+escapeHtml(names.get(entry.user_id)||"GamingWorld Gamer")+' completed a challenge</strong><small>'+new Date(entry.posted_at).toLocaleDateString()+' · +'+Number(entry.points_awarded||0)+' points</small></div></div>').join("");
      }else recent.innerHTML="<p>No approved challenge achievements yet. Be the first to earn one!</p>";
      if(leadersRes.error) throw leadersRes.error;
      if(leadersRes.data?.length){
        top.innerHTML=leadersRes.data.map((player,i)=>'<a class="gw-home-top-player" href="gamers.html"><span class="gw-home-rank">#'+(player.rank||i+1)+'</span><span><strong>'+escapeHtml(names.get(player.user_id)||"GamingWorld Gamer")+'</strong><small>Global leaderboard</small></span><span class="gw-home-player-points">'+Number(player.points||0).toLocaleString()+' pts</span></a>').join("");
      }else top.innerHTML="<p>Global rankings will appear here as players earn points.</p>";
    }catch(error){
      console.warn("Homepage achievements could not load:",error);
      recent.innerHTML="<p>Challenge activity will appear here soon.</p>";
      top.innerHTML="<p>Top players will appear here soon.</p>";
    }
  }
  async function checkPersonalUnlock(){
    try{
      const {data:{user}}=await sbClient.auth.getUser();
      if(!user) return;
      const [pointsRes,entriesRes]=await Promise.all([
        sbClient.from("challenge_points").select("points").eq("user_id",user.id).maybeSingle(),
        sbClient.from("challenge_entries").select("id",{count:"exact",head:true}).eq("user_id",user.id).eq("status","approved")
      ]);
      if(pointsRes.error||entriesRes.error) return;
      const points=Number(pointsRes.data?.points||0), completed=Number(entriesRes.count||0);
      const earned=badgeRules.filter(rule=>rule.test(completed,points));
      const key="gw_seen_achievement_badges_"+user.id;
      const current=earned.map(b=>b.key);
      let previous=[];
      try{previous=JSON.parse(localStorage.getItem(key)||"null")}catch(_){}
      if(!Array.isArray(previous)){localStorage.setItem(key,JSON.stringify(current));return;}
      const newlyEarned=earned.filter(b=>!previous.includes(b.key));
      localStorage.setItem(key,JSON.stringify(current));
      if(newlyEarned.length) celebrate(newlyEarned[0]);
    }catch(error){console.warn("Achievement unlock check skipped:",error)}
  }
  document.addEventListener("DOMContentLoaded",()=>{loadHomepageAchievements();checkPersonalUnlock()});
})();
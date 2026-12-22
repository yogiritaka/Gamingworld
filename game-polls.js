(() => {
const open=document.getElementById("openPolls"); if(!open)return;
const game=new URLSearchParams(location.search).get("game"); if(!game)return;
const dialog=document.createElement("dialog"); dialog.className="gw-squad-dialog";
dialog.innerHTML='<div class="gw-dialog-head"><h2>📊 Game polls</h2><button type="button" class="close">✕</button></div><button type="button" class="create">Create poll</button><form hidden><label>Question <input name="question" required maxlength="200"></label><label>Attach image (optional, max 5 MB) <input type="file" name="image" accept="image/jpeg,image/png,image/webp"></label><div class="options"></div><button type="submit">Publish poll</button></form><p role="status"></p><div class="polls"></div>';
document.body.append(dialog);
const form=dialog.querySelector("form"), status=dialog.querySelector('[role="status"]'), list=dialog.querySelector(".polls");
form.style.cssText="display:none"; form.querySelector(".options").innerHTML=[1,2,3,4].map(i=>'<label>Option '+i+(i>2?' (optional)':'')+' <input maxlength="100" '+(i<3?'required':'')+'></label>').join("");
form.querySelectorAll("label").forEach(x=>x.style.cssText="display:block;margin:8px 0");
let user=null;
open.onclick=async()=>{dialog.showModal(); const {data}=await sbClient.auth.getUser();user=data.user; await load();};
dialog.querySelector(".close").onclick=()=>dialog.close();
dialog.querySelector(".create").onclick=()=>{if(!user){status.textContent="Log in to create a poll.";return;} form.hidden=!form.hidden; form.style.display=form.hidden?"none":"block";};
async function load(){
 status.textContent="Loading polls…"; list.replaceChildren();
 const {data,error}=await sbClient.from("game_polls").select("*").eq("game",game).order("created_at",{ascending:false}).limit(50);
 if(error){status.textContent=error.message;return;}
 status.textContent=data.length?"":"No polls yet.";
 for(const p of data){
  const {data:v,error:e}=await sbClient.from("game_poll_votes").select("choice,user_id").eq("poll_id",p.id);
  const card=document.createElement("article");card.className="gw-squad-card";list.append(card);
  const h=document.createElement("h3");h.textContent=p.question;card.append(h);
  if(p.image_path){const img=document.createElement("img");img.alt="Image for poll: "+p.question;img.src=sbClient.storage.from("poll-images").getPublicUrl(p.image_path).data.publicUrl;img.style.cssText="display:block;max-width:100%;max-height:360px;object-fit:contain;margin:10px 0;border-radius:8px";card.append(img);}
  if(e){card.append("Votes unavailable");continue;}
  const voted=v.some(x=>x.user_id===user?.id);
  p.options.forEach((opt,i)=>{
   const b=document.createElement("button"); b.type="button"; b.style.cssText="display:block;margin:6px 0;width:100%";
   b.textContent=opt+" · "+v.filter(x=>x.choice===i+1).length+" votes"; b.disabled=voted;
   b.onclick=async()=>{if(!user){status.textContent="Log in to vote.";return;} b.disabled=true; const {error}=await sbClient.from("game_poll_votes").insert({poll_id:p.id,user_id:user.id,choice:i+1});if(error){status.textContent=error.message;b.disabled=false;}else await load();};card.append(b);
  });
  if(user?.id===p.user_id){const b=document.createElement("button");b.textContent="Delete poll";b.onclick=async()=>{if(!confirm("Delete poll?"))return;const {error}=await sbClient.from("game_polls").delete().eq("id",p.id);if(error)status.textContent=error.message;else await load();};card.append(b);}
 }
}
form.onsubmit=async e=>{e.preventDefault();if(!user)return;const options=[...form.querySelectorAll(".options input")].map(x=>x.value.trim()).filter(Boolean);if(options.length<2||new Set(options.map(x=>x.toLowerCase())).size!==options.length){status.textContent="Enter at least two distinct options.";return;}const b=form.querySelector('[type="submit"]');b.disabled=true;let image_path=null;
const file=form.elements.image.files[0];
try {
 if(file){
  const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file.type];
  if(!ext || file.size>5242880) throw new Error("Choose a JPEG, PNG or WebP image under 5 MB.");
  const path=user.id+"/"+crypto.randomUUID()+"."+ext;
  const {error}=await sbClient.storage.from("poll-images").upload(path,file,{contentType:file.type});
  if(error) throw error;
  image_path=path;
 }
 const {error}=await sbClient.from("game_polls").insert({game,user_id:user.id,question:form.elements.question.value.trim(),options,image_path});
 if(error) throw error;
} catch(error){
 if(image_path) await sbClient.storage.from("poll-images").remove([image_path]);
 status.textContent=error.message;return;
} finally {b.disabled=false;}form.reset();form.hidden=true;form.style.display="none";await load();};
})();

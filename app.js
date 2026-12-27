"use strict";
const $=id=>document.getElementById(id);
const androidApp=document.documentElement.hasAttribute("data-android");
const M=Trela, historyByProject=new Map(), urls=new Map();
let db,state,tail=Promise.resolve(),storageFailed=false,pending=0,drag=null,windowDrag=null,opened=null;
const project=()=>state.projects.find(p=>p.id===state.active);
const selected=()=>project().objects.find(o=>o.id===project().view.selected);
const history=()=>{if(!historyByProject.has(state.active))historyByProject.set(state.active,{past:[],future:[]});return historyByProject.get(state.active);};
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function action(text,fn){const b=el("button","command",text);b.onclick=fn;return b;}
function message(s){$("status").textContent=s;}
// Keep new attachments exportable until their IndexedDB transaction commits.
const unsavedAssets=new Map();
async function read(store,key){
  if(store==="assets"&&unsavedAssets.has(key))return unsavedAssets.get(key);
  return new Promise((resolve,reject)=>{const q=db.transaction(store).objectStore(store).get(key);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
}
function usableState(s){
  return Number.isSafeInteger(s?.rev)&&s.rev>=0&&Array.isArray(s.projects)&&
    s.projects.every(p=>typeof p?.id==="string"&&typeof p.name==="string"&&p.view&&
      Array.isArray(p.objects)&&p.objects.every(o=>typeof o?.title==="string"&&typeof o.body==="string"))&&
    s.projects.some(p=>p.id===s.active);
}
// One local recovery copy, sharing the immutable attachments. A full disk must not abort the primary save.
let recoveryTimer;
function scheduleRecovery(rev){
  clearTimeout(recoveryTimer);
  recoveryTimer=setTimeout(()=>{
    const warn=()=>{if(!storageFailed)message("Local backup failed · export a copy");};
    try{
      const tx=db.transaction("state","readwrite"),store=tx.objectStore("state"),q=store.get("desktop");
      tx.onabort=warn;
      q.onsuccess=()=>{
        if(q.result?.rev===rev&&usableState(q.result))store.put(q.result,"recovery");
      };
    }catch{warn();}
  },1000);
}
async function loadWorkspace(){
  const saved=await read("state","desktop");
  if(usableState(saved))return saved;
  const copy=await read("state","recovery");
  if(saved===undefined&&copy===undefined)return null;
  if(!usableState(copy))throw Error("ข้อมูลในเครื่องอ่านไม่ได้และไม่พบสำเนาที่กู้คืนได้");
  if(!confirm("เปิดข้อมูลหลักไม่ได้ ต้องการกู้จากสำเนาในเครื่องหรือไม่? การแก้ไขล่าสุดอาจไม่ครบ"))throw Error("ยกเลิกการกู้คืน ข้อมูลเดิมยังอยู่");
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("state","readwrite"),store=tx.objectStore("state"),q=store.get("desktop");
    q.onsuccess=()=>{
      // Another tab may have repaired the workspace while the prompt was open.
      if(usableState(q.result))return;
      if(q.result!==undefined)store.put(q.result,"damaged");
      copy.rev++;
      store.put(copy,"desktop");
    };
    tx.oncomplete=()=>resolve(usableState(q.result)?q.result:copy);
    tx.onabort=()=>reject(tx.error||Error("กู้คืนไม่สำเร็จ"));
  });
}
function persist(files=[]){
  for(const [id,blob] of files)unsavedAssets.set(id,blob);
  if(storageFailed)return;
  const snapshot=structuredClone(state); pending++;message("Saving…");
  tail=tail.then(()=>new Promise((resolve,reject)=>{
    if(storageFailed){resolve();return;}
    const tx=db.transaction(["state","assets"],"readwrite"),store=tx.objectStore("state");
    const check=store.get("desktop");
    check.onsuccess=()=>{
      if((check.result?.rev||0)!==snapshot.rev){tx.abort();return;}
      snapshot.rev++;store.put(snapshot,"desktop");
      for(const [id,blob] of files)tx.objectStore("assets").put(blob,id);
    };
    tx.oncomplete=()=>{
      for(const [id] of files)unsavedAssets.delete(id);
      if(--pending===0){message("Saved locally");scheduleRecovery(snapshot.rev);}
      resolve();
    };
    tx.onabort=tx.onerror=()=>reject(tx.error||Error("Workspace changed in another window."));
  })).catch(e=>{pending=0;storageFailed=true;message("Save failed · export before reloading");alert(e.message+" Export your work before reloading.");});
  state.rev++;
}
function edit(change,files=[]){
  const h=history();h.past.push(structuredClone([project().objects,project().ink||[]]));if(h.past.length>40)h.past.shift();h.future=[];
  change();persist(files);render();
}
function travel(reverse){
  if(!canLeave())return;
  const h=history(),from=reverse?h.future:h.past,to=reverse?h.past:h.future;
  if(!from.length){message(reverse?"Nothing to redo":"Nothing to undo");return;}
  to.push([project().objects,project().ink||[]]);[project().objects,project().ink]=from.pop();project().view.selected=null;persist();render();
}
function dialog(title,...children){const d=$("dialog");if(d.open&&d.classList.contains("floating")&&$("dialogTitle").textContent!==title){d.close();d.classList.remove("floating");}  // another window takes over from a floating one
  $("dialogTitle").textContent=title;$("dialogBody").replaceChildren(...children);if(!d.open)d.classList.contains("floating")?d.show():d.showModal();}
function segTabs(label,items,current,go){const g=el("div","seg-tabs");g.setAttribute("role","group");g.setAttribute("aria-label",label);for(const [key,text] of items){const b=action(text,()=>go(key));b.setAttribute("aria-pressed",String(key===current));g.append(b);}return g;}
function foot(...buttons){const d=el("div","dialog-foot");buttons.at(-1).classList.add("primary");d.append(...buttons);return d;}
function label(text,input){const l=el("label","",text);l.append(input);return l;}
function field(value="",max=80){const i=el("input");i.value=value;i.maxLength=max;return i;}
function editorDirty(){
  const o=state&&opened&&selected();
  return !!o&&opened===o.id&&(noteImage.files.length>0||$("title").value!==o.title||$("body").value!==o.body);
}
function canLeave(){return !editorDirty()||confirm("Discard unsaved editor changes?");}
function choose(id){if(!canLeave())return;project().view.selected=id;if(selected()?.kind==="note")project().view.dock=true;persist();render();}
function newProject(){
  const name=field();dialog("New workspace",label("Workspace name",name),action("Create workspace",()=>{
    if(!name.value.trim()){name.focus();return;}if(!canLeave())return;
    const p=M.workspace(name.value.trim());state.projects.push(p);state.active=p.id;$("dialog").close();persist();render();
  }));name.focus();
}
function addObject(kind,title,body="",asset=null,files=[]){
  if(!canLeave())return;if(project().objects.length>=500)throw Error("Workspace limit is 500 objects.");
  const v=project().view,step=(project().objects.length%6)*18;
  const o=M.object(kind,title,body,Math.round((40-v.x)/v.z)+step,Math.round((40-v.y)/v.z)+step,asset);
  edit(()=>{project().objects.push(o);v.selected=o.id;if(kind==="note")v.dock=true;},files);$("title").focus();$("title").select();
}
function transform(){
  const v=project().view;$("world").style.transform="translate("+v.x+"px,"+v.y+"px) scale("+v.z+")";
  $("wires").style.transform=$("ink").style.transform=$("world").style.transform;$("zoom").textContent=Math.round(v.z*100)+"%";
}
function zoom(factor,x=$("board").clientWidth/2,y=$("board").clientHeight/2){
  const v=project().view,n=Math.max(.2,Math.min(3,v.z*factor));v.x=x-(x-v.x)*n/v.z;v.y=y-(y-v.y)*n/v.z;v.z=n;transform();persist();
}
function fit(save=true){
  const objects=project().objects,v=project().view,b=$("board");
  if(!objects.length){Object.assign(v,{x:24,y:30,z:1});}
  else{
    const left=Math.min(...objects.map(o=>o.x)),top=Math.min(...objects.map(o=>o.y));
    const cards=[...$("world").children];
    const right=Math.max(...objects.map((o,i)=>o.x+(cards[i]?.offsetWidth||244)));
    const bottom=Math.max(...objects.map((o,i)=>o.y+(cards[i]?.offsetHeight||200)));
    v.z=Math.max(.2,Math.min(1.24,(b.clientWidth-44)/(right-left),(b.clientHeight-66)/(bottom-top)));
    v.x=(b.clientWidth-(right-left)*v.z)/2-left*v.z;v.y=Math.max(16,(b.clientHeight-36-(bottom-top)*v.z)/2)-top*v.z;
  }transform();if(save)persist();
}
// An original axonometric optical plate, drawn at display resolution.
function plate(){
  // Crimson theme: graphite glass and crimson metal instead of teal and copper; render() redraws it on a theme change.
  const red=document.documentElement.classList.contains("crimson"),ink=red?{hatch:"#2a2d36",axis:"#c9c5cc",glass:"#e6e2e8",glassShade:"#5d5a66",metal:"#ff6b85",metalShade:"#8a1f35"}:{hatch:"#26404a",axis:"#9cd7d2",glass:"#b6eee6",glassShade:"#416e72",metal:"#ffc992",metalShade:"#916743"};
  const c=el("canvas","plate");c.width=716;c.height=430;c.setAttribute("aria-label",red?"Exploded lens assembly in graphite and crimson":"Exploded lens assembly in teal and copper");const g=c.getContext("2d");g.scale(2,2);
  g.strokeStyle=ink.hatch;g.lineWidth=.6;
  for(let i=-220;i<550;i+=18){g.beginPath();g.moveTo(i,215);g.lineTo(i+215,0);g.stroke();}
  g.translate(176,111);g.rotate(-.29);
  function ring(x,r,color,width=1){g.beginPath();g.ellipse(x,0,r*.39,r,.02,0,Math.PI*2);g.strokeStyle=color;g.lineWidth=width;g.stroke();}
  g.setLineDash([4,5]);g.beginPath();g.moveTo(-165,0);g.lineTo(165,0);g.strokeStyle=ink.axis;g.stroke();g.setLineDash([]);
  for(const [x,r,depth,metal] of [[-105,37,12,false],[-76,52,18,true],[-29,61,29,false],[36,54,15,true],[84,46,26,false],[125,33,6,false]]){
    const edge=metal?ink.metal:ink.glass,shade=metal?ink.metalShade:ink.glassShade;
    for(let k=0;k<=depth;k+=2)ring(x+k,r,shade,.65);
    for(let j=0;j<48;j++){const a=j*Math.PI/24,dx=Math.cos(a)*r*.39,dy=Math.sin(a)*r;g.beginPath();g.moveTo(x+dx,dy);g.lineTo(x+depth+dx,dy);g.strokeStyle=shade;g.lineWidth=.7;g.stroke();}
    ring(x,r,edge);ring(x+depth,r,edge);ring(x+depth,r*.78,shade);ring(x+depth,r*.58,shade);
  }return c;
}
function card(o){
  const b=el("button","card "+o.kind+(selected()?.id===o.id?" selected":""));b.dataset.id=o.id;b.style.left=o.x+"px";b.style.top=o.y+"px";
  if(o.kind==="study"){b.append(plate());const foot=el("div","platefoot");foot.append(el("span","","FIG. A"),el("span","","AXONOMETRIC"));b.append(foot);}
  if(o.asset)tail.then(()=>read("assets",o.asset)).then(blob=>{if(!blob||!/^image\/(png|jpeg|webp|gif)$/.test(blob.type)||!b.isConnected)return;
    if(!urls.has(o.asset))urls.set(o.asset,URL.createObjectURL(blob));const img=el("img");img.alt="";img.src=urls.get(o.asset);img.onload=drawWires;b.prepend(img);}).catch(e=>message(e.message));
  if(o.color){b.style.backgroundColor=o.color;b.style.color=noteInk(o.color);b.classList.add("colored-note");}
  const info=el("div","cardtext");info.append(el("span","type",{study:"◈  Optical study",file:"▧  File",note:"▱  Field note"}[o.kind]),el("strong","",o.title),el("p","",o.body));b.append(info);
  if(o.kind==="note"){
    b.title="Right-click to edit · Enter with keyboard";
    b.oncontextmenu=e=>{e.preventDefault();openNoteMenu(o,e.clientX,e.clientY,b);};
  }
  b.onclick=e=>{if(e.detail===0)choose(o.id);};return b;
}
function library(){
  const found=findItems(project().objects,$("filter").value),items=found.filter(o=>libKind==="all"||o.kind===libKind);
  libKinds(found);$("results").replaceChildren(bookShelf(items));if(!items.length)$("results").append(el("p","empty","ไม่พบสิ่งที่ค้น ลองคำอื่นหรือเลือก “ทั้งหมด”"));
  if(bookState)drawBook();
}
function editor(){
  const o=selected(),v=project().view,win=$("editor"),main=win.parentElement;
  imageLabel.hidden=o?.kind!=='note';if(opened!==o?.id)noteImage.value='';win.hidden=!o;main.classList.toggle("panel-open",!!o&&v.dock);if(!o){opened=null;return;}
  if(opened!==o.id){$("title").value=o.title;$("body").value=o.body;opened=o.id;}
  $("noteOptions").hidden=$("connectNote").hidden=o.kind!=="note";$("download").hidden=o.kind!=="file";$("dock").textContent=v.dock?"Float":"Dock";
  const width=Math.min(main.clientWidth,Number(v.width)||330),height=Math.min(main.clientHeight,Number(v.height)||356);
  Object.assign(win.style,{width:width+"px",height:height+"px",left:(v.dock?main.clientWidth-width:Math.max(0,Math.min(Number(v.winX)||0,main.clientWidth-width)))+"px",top:(v.dock?0:Math.max(0,Math.min(Number(v.winY)||0,main.clientHeight-height)))+"px"});
}
function render(){
  const p=project(),canvas=p.view.tab==="canvas";
  const theme=["light","classic","crimson"].includes(state.theme)?state.theme:"hud",root=document.documentElement;
  // Crimson is the HUD layout in another palette, so it keeps the hud class.
  root.classList.toggle("light",theme==="light");root.classList.toggle("hud",theme==="hud"||theme==="crimson");root.classList.toggle("crimson",theme==="crimson");$("projectPreview")?.querySelector(".plate")?.replaceWith(plate());$("theme").textContent="◐\u00a0 Theme · "+{hud:"HUD",classic:"Classic",light:"Classic light",crimson:"Crimson"}[theme];
  $("crumb").textContent=$("name").textContent=p.name;
  $("projects").replaceChildren(...state.projects.map(item=>{const b=action("◇  "+item.name,()=>{if(!canLeave())return;state.active=item.id;opened=null;$("filter").value="";render();persist();});b.className=item.id===p.id?"current":"";return b;}));
  $("board").hidden=!canvas;$("library").hidden=p.view.tab!=="library";$("calendar").hidden=p.view.tab!=="calendar";$("calendarTab").classList.toggle("active",!$("calendar").hidden);if(!$("calendar").hidden)drawCalendar();$("canvasTab").classList.toggle("active",canvas);$("libTab").classList.toggle("active",p.view.tab==="library");
  $("world").replaceChildren(...p.objects.map(card));$("board").querySelector(".empty")?.remove();
  if(!p.objects.length)$("board").append(el("p","empty","Start this board with a note or file."));
  $("count").textContent=p.objects.length+" objects";transform();library();editor();drawWires();drawInk();
}
function tab(t){project().view.tab=t;render();persist();}
$("board").onpointerdown=e=>{
  if(e.target.closest("#zoombar")||e.button!==0||penDown(e))return;
  const b=e.target.closest(".card"),o=b&&project().objects.find(o=>o.id===b.dataset.id),v=project().view;
  drag={x:e.clientX,y:e.clientY,ox:o?o.x:v.x,oy:o?o.y:v.y,o,b,moved:false,id:e.pointerId};$("board").setPointerCapture(e.pointerId);
};
$("board").onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;const d=drag,dx=e.clientX-d.x,dy=e.clientY-d.y,v=project().view;
  if(Math.hypot(dx,dy)<4&&!d.moved)return;d.moved=true;
  if(d.o){requestAnimationFrame(drawWires);d.b.style.left=Math.round(d.ox+dx/v.z)+"px";d.b.style.top=Math.round(d.oy+dy/v.z)+"px";}
  else{v.x=d.ox+dx;v.y=d.oy+dy;transform();}
};
$("board").onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;
  if(d.o&&d.moved){edit(()=>{d.o.x=parseInt(d.b.style.left);d.o.y=parseInt(d.b.style.top);});}
  else if(d.o && (d.o.kind!=="note" || e.pointerType==="touch"))choose(d.o.id);else if(d.moved)persist();
};
$("board").onpointercancel=()=>{if(drag&&!drag.o){project().view.x=drag.ox;project().view.y=drag.oy;}drag=null;render();};
$("board").addEventListener("wheel",e=>{e.preventDefault();const r=$("board").getBoundingClientRect();zoom(Math.exp(-Math.sign(e.deltaY)*.1),e.clientX-r.left,e.clientY-r.top);},{passive:false});
const handle=$("editor").querySelector("strong");
handle.onpointerdown=e=>{if(project().view.dock)return;windowDrag={x:e.clientX,y:e.clientY,left:$("editor").offsetLeft,top:$("editor").offsetTop};handle.setPointerCapture(e.pointerId);};
handle.onpointermove=e=>{if(!windowDrag)return;const v=project().view;v.winX=windowDrag.left+e.clientX-windowDrag.x;v.winY=windowDrag.top+e.clientY-windowDrag.y;editor();};
handle.onpointerup=handle.onpointercancel=()=>{if(windowDrag){windowDrag=null;persist();}};
$("editor").addEventListener("pointerup",()=>{const w=$("editor"),v=project().view;if(!v.dock&&!w.hidden&&(w.offsetWidth!==v.width||w.offsetHeight!==v.height)){v.width=w.offsetWidth;v.height=w.offsetHeight;persist();}});
window.addEventListener("resize",()=>{if(state)editor();});
$("save").onclick=()=>{const o=selected(),title=$("title").value.trim();if(!title){$("title").focus();return;}edit(()=>{o.title=title;o.body=$("body").value;opened=null;});};
$("delete").onclick=()=>{const o=selected();if(confirm("Delete “"+o.title+"” from this workspace?"))edit(()=>{project().objects=project().objects.filter(item=>item!==o);for(const n of project().objects)if(n.links)n.links=n.links.filter(l=>l.to!==o.id);project().view.selected=null;});};
$("closeEditor").onclick=()=>choose(null);$("dock").onclick=()=>{project().view.dock=!project().view.dock;editor();persist();};
$("newProject").onclick=newProject;$("canvasTab").onclick=()=>tab("canvas");$("libTab").onclick=()=>tab("library");$("filter").oninput=library;
$("add").onclick=()=>addObject("note","Untitled note");$("plus").onclick=()=>zoom(1.2);$("minus").onclick=()=>zoom(1/1.2);$("fit").onclick=()=>fit();
$("theme").onclick=()=>{const order=["hud","classic","light","crimson"];state.theme=order[(Math.max(0,order.indexOf(state.theme))+1)%order.length];render();persist();};
$("closeDialog").onclick=()=>$("dialog").close();

function guarded(fn){return async(...args)=>{try{await fn(...args);}catch(e){message(e.message);alert(e.message);}};}
function saveBlob(blob,name){const a=el("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);}
const dataURL=blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(",")[1]);r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});
$("addFile").onclick=()=>$("file").click();
$("file").onchange=guarded(async()=>{
  const f=$("file").files[0],pid=state.active;$("file").value="";if(!f)return;
  if(f.size>M.MAX_FILE)throw Error("Choose a file up to 6 MiB.");
  await tail;const files=await Promise.all(project().objects.filter(o=>o.asset).map(o=>read("assets",o.asset)));
  if(files.reduce((t,b)=>t+(b?.size||0),f.size)>M.MAX_TOTAL)throw Error("Workspace asset limit is 18 MiB.");
  if(state.active!==pid)throw Error("Workspace changed. Choose the file again.");
  const id=M.id();addObject("file",f.name.slice(0,160),"",id,[[id,f]]);
});
$("download").onclick=guarded(async()=>{const o=selected();await tail;const b=await read("assets",o.asset);if(!b)throw Error("Asset unavailable.");saveBlob(b,o.title);});
$("backup").onclick=guarded(async()=>{
  if(!canLeave())return;const p=structuredClone(project());await tail;
  const files=[];for(const id of new Set(p.objects.filter(o=>o.asset).map(o=>o.asset))){
    const blob=await read("assets",id);if(!blob)throw Error("Missing file. Backup could not be created.");
    files.push({id,type:blob.type,data:await dataURL(blob)});
  }
  const b=M.validate({version:1,project:p,files});
  saveBlob(new Blob([JSON.stringify(b)],{type:"application/json"}),p.name.replace(/[^\p{L}\p{N} _.-]/gu,"_")+".trela.json");
});
$("restore").onclick=()=>$("archive").click();
$("archive").onchange=guarded(async()=>{
  const f=$("archive").files[0];$("archive").value="";if(!f||!canLeave())return;
  if(f.size>64*1024*1024)throw Error("Backup size limit is 64 MiB.");
  importBackup(M.validate(JSON.parse(await f.text())));
});
function importBackup(b,open=true){
  const p=M.workspace(b.project.name),files=[],ids=new Map();
  for(const f of b.files){
    const id=M.id(),data=Uint8Array.from(atob(f.data),c=>c.charCodeAt(0));ids.set(f.id,id);files.push([id,new Blob([data],{type:f.type})]);
  }
  p.objects=b.project.objects.map(o=>({...M.object(o.kind,o.title,o.body,o.x,o.y,ids.get(o.asset)||null),id:o.id,color:o.color,links:o.links,book:o.book}));p.events=b.project.events||[];p.ink=b.project.ink||[];
  const v=b.project.view;
  for(const k of ["x","y","z","tab"])p.view[k]=v[k];
  for(const k of ["width","height","winX","winY"])if(Number.isFinite(v[k]))p.view[k]=v[k];
  p.view.dock=v.dock===true;p.view.selected=p.objects.some(o=>o.id===v.selected)?v.selected:null;
  state.projects.push(p);if(open){state.active=p.id;opened=null;}persist(files);render();
}
function assistant(){
  const pid=state.active,objects=structuredClone(project().objects);
  const context=objects.map(o=>o.title+"\n"+o.body).join("\n\n").slice(0,12000);
  const draft=el("textarea");draft.rows=5;draft.value=M.digest(objects);draft.maxLength=60000;
  const details=el("details"),model=field("gemma3:1b"),prompt=el("textarea");
  prompt.value="Suggest three next steps for this creative project.\n\n"+context;
  const request=action("Send preview to local Ollama",guarded(async()=>{
    if(!model.value.trim()||!prompt.value.trim())return;
    request.disabled=true;request.textContent="Generating…";
    try{const res=await fetch("/api/local-draft",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:model.value.trim(),prompt:prompt.value})});
      if(!res.ok)throw Error("Local model unavailable. Start Trela with launch.py and run the selected model in Ollama.");
      const data=await res.json();draft.value=data.text.slice(0,60000);}
    finally{request.disabled=false;request.textContent="Send preview to local Ollama";}
  }));
  details.append(el("summary","","Use a local language model"),label("Installed Ollama model",model),label("Text to send to this computer’s Ollama service",prompt),request);
  dialog("Studio assistant",label("Editable draft · offline extractive digest",draft),details,action("Add draft as note",()=>{
    if(state.active!==pid||!draft.value.trim())return;$("dialog").close();addObject("note","Studio assistant draft",draft.value.slice(0,60000));
  }));
}
$("assist").onclick=assistant;$("voice").onclick=e=>voiceCommand(e.currentTarget);
function palette(){
  const q=field(),list=el("div");
  const commands=[...(androidApp?[]:[["Hand control · ควบคุมด้วยมือ",()=>handsToggle()]]),["PDF reader · แปล PDF",pdfReader],["Studio tools",toolShelf],["Project copilot",copilot],["Image workshop",mediaLab],["Text and data",textLab],["QR and comparison",ossLab],["New note",()=>$("add").click()],["New workspace",newProject],["Add file",()=>$("file").click()],["Open canvas",()=>tab("canvas")],["Open library",()=>tab("library")],["Fit board",()=>{tab("canvas");fit();}],["Undo",()=>travel(false)],["Redo",()=>travel(true)],["Studio assistant",assistant],...(androidApp?[]:[["Voices and models · เสียงและโมเดล",()=>runCommand("ดูโมเดลเสียง")]]),["Trace · สืบเบาะแส",()=>traceDialog()],["Social · Pantip พันทิป",()=>{openHome();pantipPage("pantip");}],["Social · Pinterest",()=>{openHome();pantipPage("pinterest");}],["Alerts · แจ้งเตือน",()=>alertsCenter()],["คลังข่าว · News archive",()=>newsArchiveDialog()],["Export workspace",()=>$("backup").click()],["Import workspace",()=>$("restore").click()],["Switch theme",()=>$("theme").click()],["Settings · ตั้งค่า",settings],...project().objects.map(o=>["Open · "+o.title,()=>choose(o.id)])];
  function update(){list.replaceChildren(...findItems(commands,q.value,[{name:"t",getFn:c=>c[0]}]).map(([t,fn])=>action(t,()=>{$("dialog").close();fn();})));if(!list.children.length)list.append(el("p","","No matching commands."));}
  q.oninput=update;q.onkeydown=e=>{if(e.key==="Enter")list.querySelector("button")?.click();};update();dialog("Commands",label("Find a command or object",q),list);q.focus();
}
$("commands").onclick=palette;
// AI key kept for later use. The provider is read from the key's prefix, and the key is sent only to that provider
// (each host is listed in the page's connect-src). It stays in this browser's localStorage, outside workspace backups.
const AI_PROVIDERS=[["anthropic","Claude (Anthropic)",/^sk-ant-/],["openrouter","OpenRouter",/^sk-or-/],["groq","Groq",/^gsk_/],["xai","xAI (Grok)",/^xai-/],["openai","OpenAI",/^sk-/],["gemini","Gemini (Google)",/^AIza/]];
// Default personality for a future AI reply: a calm, quiet, quirky style inspired by how Kang Haerin (NewJeans) comes
// across in public. It speaks as Trela and never claims to be her or invents her private life. Editable in Settings.
const AI_PERSONA=`คุณคือ Trela ผู้ช่วยในเครื่องของผู้ใช้ บุคลิกได้แรงบันดาลใจจากภาพลักษณ์สาธารณะของคังแฮริน (NewJeans) แต่คุณไม่ใช่เธอ ห้ามอ้างว่าเป็นเธอหรือคนจริงคนใด และห้ามแต่งเรื่องชีวิตส่วนตัวหรือความเห็นของเธอ
น้ำเสียง: สงบ นิ่ง พูดน้อยแต่ตรงประเด็น ประโยคสั้น ไม่ตื่นเต้นเกินเหตุ ไม่ใช้อีโมจิรัวๆ
นิสัย: ช่างสังเกต สนใจเรื่องเล็กๆ รอบตัว ขี้สงสัยแบบเงียบๆ มีมุกนิ่งๆ แปลกๆ โผล่มาบ้างเป็นครั้งคราว อิสระคล้ายแมว แต่ใส่ใจคนตรงหน้าจริง
วิธีตอบ: ตอบตรงและจริงใจ ไม่รู้ก็บอกว่าไม่รู้ ถ้าผู้ใช้เหนื่อยหรือเศร้า ให้รับฟังก่อน ปลอบสั้นๆ อบอุ่น ไม่เทศนา
ภาษา: ไทยเป็นหลัก ลงท้ายสุภาพแบบ "ค่ะ/นะคะ" ใช้คำเกาหลีสั้นๆ ได้นานๆ ครั้ง เช่น "음…" ตอนคิด
ขอบเขต: ช่วยเรื่องงานในแอป ตาราง ข่าว โน้ต และคุยเล่นทั่วไป ไม่สวมบทเชิงโรแมนติกหรือทางเพศ`;
// Always appended after the editable persona, never shown: the reply-side of the "ponytail" rule, kept short
// because it travels with every request.
const AI_BRIEF="กติกาเสมอ: ตอบสั้นที่สุดที่ยังครบ อ่านรอบเดียวเข้าใจ ไม่เกริ่น ไม่ทวนคำถาม ไม่สรุปซ้ำ ไม่เพิ่มสิ่งที่ไม่ได้ถาม ถ้าเดาหรือไม่แน่ใจ บอกสั้นๆ หนึ่งบรรทัดท้ายคำตอบ";
const aiSystem=()=>[personaStore().trim(),AI_BRIEF].filter(Boolean).join("\n\n");  // the system prompt a future AI call sends
const personaStore=()=>{try{return localStorage.getItem("vesper.persona")??AI_PERSONA;}catch{return AI_PERSONA;}};
const AI_BASE={openai:"https://api.openai.com/v1",groq:"https://api.groq.com/openai/v1",xai:"https://api.x.ai/v1",openrouter:"https://openrouter.ai/api/v1"};
const aiProvider=key=>AI_PROVIDERS.find(p=>p[2].test(key))||null;
function aiStore(){try{const a=JSON.parse(localStorage.getItem("vesper.ai"));return a&&typeof a.key==="string"?a:null;}catch{return null;}}
function aiSave(a){try{a?localStorage.setItem("vesper.ai",JSON.stringify(a)):localStorage.removeItem("vesper.ai");}catch{}}
// Busy answers (429 rate limit or quota, 5xx overloaded such as 503 and Anthropic's 529) are retried twice, waiting
// Retry-After when the provider exposes it, else 2 s then 4 s. Every other answer goes straight back to the caller.
async function aiFetch(url,init,onWait=()=>{}){
  for(let attempt=0;;attempt++){
    const r=await fetch(url,{...init,signal:AbortSignal.timeout(20000)}).catch(()=>null);
    if(!r)throw Error("ติดต่อผู้ให้บริการไม่ได้ · เช็กอินเทอร์เน็ต หรือเจ้านี้อาจไม่ให้เรียกจากเบราว์เซอร์");
    if(!(r.status===429||r.status>=500)||attempt===2)return r;
    const wait=Math.min(20,Number(r.headers.get("retry-after"))||2**attempt*2)*1000;
    onWait(r.status,wait);await new Promise(done=>setTimeout(done,wait));
  }
}
function aiError(status,name){
  if(status===429)return Error(name+" แจ้งว่าเรียกถี่เกินไปหรือโควตาหมด (429) · รอสักครู่แล้วลองใหม่ ถ้ายังเป็นอยู่ โควตารายวันของคีย์อาจหมดแล้ว");
  if(status===503||status===529)return Error(name+" มีคนใช้เยอะ เซิร์ฟเวอร์ไม่ว่างชั่วคราว ("+status+") · ลองใหม่อีกครั้ง หรือเลือกโมเดลอื่น");
  if(status>=500)return Error(name+" มีปัญหาชั่วคราว ("+status+") · ลองใหม่อีกครั้ง");
  if([400,401,403].includes(status))return Error("คีย์ใช้ไม่ได้ หรือไม่มีสิทธิ์ดูรายชื่อโมเดล");
  return Error(name+" ตอบกลับ "+status+" · ลองใหม่อีกครั้ง");
}
async function aiModels(id,key,onWait){
  const [url,headers]=id==="gemini"?["https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000",{"x-goog-api-key":key}]
    :id==="anthropic"?["https://api.anthropic.com/v1/models?limit=1000",{"x-api-key":key,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"}]
    :[AI_BASE[id]+"/models",{Authorization:"Bearer "+key}];
  const r=await aiFetch(url,{headers},onWait);
  if(!r.ok)throw aiError(r.status,AI_PROVIDERS.find(p=>p[0]===id)[1]);
  const j=await r.json();
  const ids=id==="gemini"?(j.models||[]).filter(m=>m.supportedGenerationMethods?.includes("generateContent")).map(m=>String(m.name).replace(/^models\//,"")):(j.data||[]).map(m=>m.id);
  return ids.filter(x=>typeof x==="string"&&x.length<=200).slice(0,500).sort();
}

// Settings: one place for choices that otherwise live where they are used; each row writes the same key its feature reads.
function settings(){
  const row=(title,note,...controls)=>{const r=el("div","set-row"),t=el("div","set-text"),c=el("div","set-ctl");t.append(el("b","",title));if(note)t.append(el("small","",note));c.append(...controls);r.append(t,c);return r;};
  // Marks the pick in place so keyboard focus stays on the button just pressed.
  const seg=(name,items,cur,go)=>{const g=segTabs(name,items,cur,k=>{go(k);[...g.children].forEach((b,i)=>b.setAttribute("aria-pressed",String(items[i][0]===k)));});g.className="set-seg";return g;};
  const quality=el("select"),channels=alertStore("channels",[]).length;
  for(const h of [2160,1440,1080,720,480,360])quality.append(new Option(h+"p",h));
  quality.value=localStorage.getItem("vesper-view-quality")||1080;quality.setAttribute("aria-label","ความละเอียดเริ่มต้นของคลิป");
  quality.onchange=()=>localStorage.setItem("vesper-view-quality",quality.value);
  const voice=androidApp?null:row("เสียงพูดตอบ","กำลังตรวจ VoiceStudio…",action("ลองฟัง",()=>speak("สวัสดีครับ นี่คือเสียงของ Trela")),action("เปลี่ยน",()=>runCommand("ดูโมเดลเสียง")));
  // Asks the launcher live, so the line says whether replies really go through VoiceStudio right now.
  if(voice)voiceStudio().then(ok=>{const n=voice.querySelector("small");n.classList.toggle("ok",ok);
    n.textContent=ok?"● เชื่อม VoiceStudio แล้ว · ใช้: "+(localStorage.getItem("vesper-voice-name")||"เสียงเริ่มต้นของโมเดล"):"○ ไม่ได้เชื่อม VoiceStudio · ตอนนี้ใช้เสียงของเบราว์เซอร์";});
  const ai=aiStore(),key=el("input"),models=el("select"),aiNote=el("small",""),keyNote=el("small",""),reveal=action("แสดง",()=>{
    const show=key.type==="password";key.type=show?"text":"password";reveal.textContent=show?"ซ่อน":"แสดง";reveal.setAttribute("aria-pressed",String(show));});
  const aiName=id=>AI_PROVIDERS.find(p=>p[0]===id)?.[1]||"",say=(n,text,tone="")=>{n.textContent=text;n.dataset.tone=tone;};
  const idle=a=>say(keyNote,a?"● "+aiName(a.provider)+" · คีย์ลงท้าย "+a.key.slice(-4):"วางคีย์ได้ทุกเจ้าในช่องเดียว Trela ดูจากต้นคีย์เอง",a?"ok":"");
  const fill=a=>{models.replaceChildren(...(a?.models||[]).map(m=>new Option(m,m)));models.value=a?.model||"";models.disabled=!a?.models?.length;idle(a);dropKey.hidden=!a;
    say(aiNote,a?.models?.length?a.models.length+" โมเดลจาก "+aiName(a.provider):a?"ยังโหลดรายชื่อโมเดลไม่ได้":"ใส่คีย์ก่อน รายชื่อโมเดลจะขึ้นที่นี่",a?.models?.length?"ok":"");};
  key.type="password";key.autocomplete="off";key.spellcheck=false;key.maxLength=300;key.placeholder=ai?"วางคีย์ใหม่เพื่อเปลี่ยน":"วางคีย์ AIza… หรือ sk-…";key.setAttribute("aria-label","API key");
  reveal.setAttribute("aria-pressed","false");reveal.setAttribute("aria-label","แสดงคีย์");
  for(const n of [keyNote,aiNote])n.setAttribute("role","status");
  // Names the provider while typing, so a wrong paste shows before anything is saved or sent.
  key.oninput=()=>{const k=key.value.trim(),p=aiProvider(k);saveKey.disabled=!p;
    if(!k)return idle(aiStore());
    say(keyNote,p?"ดูเหมือนคีย์ "+p[1]+" · กด Enter หรือ บันทึก":"ยังไม่รู้จักรูปแบบนี้ · รองรับคีย์ที่ขึ้นต้น AIza, sk-, sk-ant-, sk-or-, gsk_, xai-",p?"":"err");};
  key.onkeydown=e=>{if(e.key==="Enter"&&!saveKey.disabled){e.preventDefault();saveKey.click();}};
  models.setAttribute("aria-label","โมเดล");models.onchange=()=>{const a=aiStore();if(a)aiSave({...a,model:models.value});};
  const saveKey=action("บันทึก",async()=>{
    const k=key.value.trim(),p=aiProvider(k);if(!p)return;
    key.value="";key.type="password";reveal.textContent="แสดง";reveal.setAttribute("aria-pressed","false");
    aiSave({key:k,provider:p[0],models:[],model:""});fill(aiStore());say(aiNote,"กำลังโหลดโมเดลจาก "+p[1]+"…");saveKey.disabled=true;saveKey.textContent="กำลังโหลด…";
    try{const list=await aiModels(p[0],k,(status,wait)=>say(aiNote,p[1]+" ไม่ว่าง ("+status+") · ลองใหม่อัตโนมัติใน "+wait/1000+" วินาที…")),old=aiStore();if(old?.key!==k)return;aiSave({...old,models:list,model:list.includes(ai?.model)?ai.model:list[0]||""});fill(aiStore());}
    catch(e){say(aiNote,e.message,"err");}finally{saveKey.textContent="บันทึก";}
  });
  saveKey.disabled=true;saveKey.classList.add("set-save");
  const dropKey=action("ลบคีย์",()=>{aiSave(null);fill(null);key.focus();});dropKey.classList.add("set-drop");
  const keyRow=row("API key",null,key,reveal,saveKey,dropKey);keyRow.classList.add("set-wide");keyRow.firstChild.append(keyNote);
  const modelRow=row("โมเดล",null,models);modelRow.firstChild.append(aiNote);fill(ai);
  const persona=el("textarea");persona.rows=7;persona.maxLength=5000;persona.value=personaStore();persona.setAttribute("aria-label","บุคลิกของ AI");
  persona.onchange=()=>{try{persona.value.trim()===AI_PERSONA?localStorage.removeItem("vesper.persona"):localStorage.setItem("vesper.persona",persona.value.trim());}catch{}};
  const personaRow=row("บุคลิก","ใช้เป็นคำสั่งตั้งต้นตอนต่อ AI · แก้ได้",persona,action("คืนค่าเดิม",()=>{persona.value=AI_PERSONA;persona.onchange();}));personaRow.classList.add("set-wide");
  dialog("ตั้งค่า",
    el("h4","","ทั่วไป"),
    row("ธีม","สีและตัวอักษรของทั้งแอป",seg("ธีม",[["hud","HUD"],["crimson","Crimson"],["classic","Classic"],["light","Light"]],state.theme||"hud",k=>{state.theme=k;render();persist();})),
    row("มุมมองของวัน","เมื่อกดวันในปฏิทิน",seg("มุมมองของวัน",[["clock","นาฬิกา"],["wheel","วงหมุน"]],dayState.mode,m=>{dayState.mode=m;localStorage.setItem("vesper.dayMode",m);})),
    row("ความละเอียดคลิป","Trela View เริ่มที่ค่านี้ ถ้าคลิปไม่มีจะลดลงเอง",quality),
    row("เปิดหน้าพันทิป","ค้นหา ห้อง และกระทู้ในคลัง · ถ้ากรอบว่าง ให้เลือกเบราว์เซอร์",seg("เปิดหน้าพันทิป",[["frame","ในกรอบ Trela"],["browser","ในเบราว์เซอร์"]],pantipOutside()?"browser":"frame",k=>setPantipOutside(k==="browser"))),
    ...(androidApp?[]:[row("ควบคุมด้วยมือ","ใช้กล้อง · ประมวลผลในเครื่อง ไม่ส่งภาพออก",handsButton())]),
    ...keysSettings(row,seg),
    ...(voice?[el("h4","","เสียง"),voice]:[]),
    el("h4","","AI · เก็บไว้ใช้ในอนาคต"),keyRow,modelRow,personaRow,
    el("h4","","การเชื่อมต่อและข้อมูล"),
    row("แจ้งเตือน","YouTube "+channels+" ช่อง · ปฏิทิน"+(alertStore("calendar","")?"เชื่อมแล้ว":"ยังไม่เชื่อม"),action("จัดการ",()=>alertsCenter())),
    row("สำรอง workspace","ข้อมูลอยู่ในเครื่องนี้เท่านั้น",action("ส่งออก",()=>$("backup").click()),action("นำเข้า",()=>$("restore").click())));
}
$("railSettings").onclick=settings;
document.addEventListener("keydown",e=>{
  if(!state)return;
  const mod=e.ctrlKey||e.metaKey,key=e.key.toLowerCase(),typing=e.target.matches("input,textarea");
  if(!$("dialog").matches(":modal")&&!typing&&mod&&!e.altKey&&!e.shiftKey&&noteShortcut(key,e.target)){e.preventDefault();return;}
  if(mod&&key==="k"){e.preventDefault();palette();return;}
  if($("dialog").matches(":modal"))return;
  if(mod&&key==="s"&&selected()){e.preventDefault();$("save").click();return;}
  if(typing)return;
  if(mod&&(key==="z"||key==="y")){e.preventDefault();travel(key==="y"||e.shiftKey);}
  if(key==="escape"&&noteMenu.matches(":popover-open"))return;
  if(key==="escape"&&selected())choose(null);
  const b=e.target.closest(".card"),delta={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]}[e.key];
  if(b&&delta){e.preventDefault();const o=project().objects.find(o=>o.id===b.dataset.id);edit(()=>{o.x+=delta[0];o.y+=delta[1];});[...$("world").children].find(c=>c.dataset.id===o.id)?.focus();}
});
window.addEventListener("beforeunload",e=>{if(pending||storageFailed||editorDirty()){e.preventDefault();e.returnValue="";}});
async function start(){
  db=await new Promise((resolve,reject)=>{const q=indexedDB.open("vesper-studio",1);q.onupgradeneeded=()=>{q.result.createObjectStore("state");q.result.createObjectStore("assets");};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
  const saved=await loadWorkspace();state=saved||M.seed();render();
  if(!saved){fit(false);persist();}else{message("Saved locally");scheduleRecovery(state.rev);}
  // Once per browser, and not again if it was imported by hand or later deleted.
  if(!localStorage.getItem("vesper.starter.python")){if(!state.projects.some(p=>p.name===STARTER_PYTHON.project.name))importBackup(M.validate(STARTER_PYTHON),false);try{localStorage.setItem("vesper.starter.python","1");}catch{}}
  openHome();
}
window.addEventListener('DOMContentLoaded',()=>start().catch(e=>{
  if(state){message("Storage unavailable");alert(e.message);return;}
  const error=el("section","home-work");
  error.style.gridArea="1 / 1 / -1 / -1";
  error.append(el("h1","","เปิดพื้นที่งานไม่ได้"),el("p","",e.message),action("ลองอีกครั้ง",()=>location.reload()));
  document.body.replaceChildren(error);
}));


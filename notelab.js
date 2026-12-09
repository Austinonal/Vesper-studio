"use strict";
function noteInk(color){
  const [r,g,b]=color.slice(1).match(/../g).map(c=>parseInt(c,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b>.179?"#000000":"#ffffff";
}
const noteMenu=el("div","note-menu");
noteMenu.popover="auto";noteMenu.setAttribute("aria-label","เครื่องมือโน้ต");document.body.append(noteMenu);
let copiedNote=null,menuNote=null;
function copyNote(o){
  copiedNote=structuredClone(o);message("คัดลอกโน้ตแล้ว");
}
const insertNote=guarded(async(source,x,y)=>{
  if(!source||!canLeave())return;
  const p=project(),prior=selected();
  let files=[];
  if(source.asset){
    await tail;const blob=await read("assets",source.asset);
    if(!blob)throw Error("ไม่พบรูปที่แนบกับโน้ต");
    files=await imageForNote(null,blob);
  }
  if(p!==project()||prior!==selected())return;
  if(p.objects.length>=500)throw Error("Workspace limit is 500 objects.");
  const o=M.object("note",source.title,source.body,x,y,files[0]?.[0]||null);
  if(source.color)o.color=source.color;
  edit(()=>{p.objects.push(o);p.view.selected=o.id;p.view.dock=true;},files);
});
function openNoteMenu(o,x,y,anchor){
  noteMenu.hidePopover();menuNote=o;noteMenu.replaceChildren();
  function row(label,hint,run,disabled=false){
    const b=action(label,()=>{noteMenu.hidePopover();run();});
    if(hint)b.append(el("kbd","",hint));b.disabled=disabled;noteMenu.append(b);
  }
  function tool(id){
    if(selected()!==o)choose(o.id);
    if(selected()!==o)return;
    if(id==="title")$(id).focus();else $(id).click();
  }
  if(o){
    row("แก้ไขโน้ต","",()=>tool("title"));
    row("เพิ่มรูป","",()=>{if(selected()!==o)choose(o.id);if(selected()===o)noteImage.click();});
    row("ลูกศร · Arrows","",()=>tool("connectNote"));
    row("สีและรูปภาพ · Image & design","",()=>tool("noteOptions"));
    noteMenu.append(el("hr"));
    row("คัดลอก","Ctrl+C",()=>copyNote(o));
  }
  const rect=$("board").getBoundingClientRect(),v=project().view;
  row("วาง","Ctrl+V",()=>insertNote(copiedNote,(x-rect.left-v.x)/v.z,(y-rect.top-v.y)/v.z),!copiedNote);
  if(o)row("ทำซ้ำ","Ctrl+D",()=>insertNote(o,o.x+24,o.y+24));
  noteMenu.showPopover();
  noteMenu.style.left=Math.max(0,Math.min(x,innerWidth-noteMenu.offsetWidth-5))+"px";
  noteMenu.style.top=Math.max(0,Math.min(y,innerHeight-noteMenu.offsetHeight-5))+"px";
  noteMenu.querySelector("button:enabled")?.focus();
}
$("board").addEventListener("contextmenu",e=>{
  if(e.defaultPrevented||!copiedNote||e.target.closest(".card,#zoombar"))return;
  e.preventDefault();openNoteMenu(null,e.clientX,e.clientY);
});
function noteShortcut(key,target){
  if(!["c","v","d"].includes(key)||!$("homePage").hidden||$("board").hidden)return false;
  const o=noteMenu.matches(":popover-open")?menuNote:project().objects.find(n=>n.id===target.closest(".card")?.dataset.id)||selected();
  if(key==="v"?!copiedNote:o?.kind!=="note")return false;
  noteMenu.hidePopover();
  if(key==="c")copyNote(o);
  else{const source=key==="v"?copiedNote:o,at=o||source;insertNote(source,at.x+24,at.y+24);}
  return true;
}
function pickOptions(pairs){
  const s=el("select");for(const [value,text] of pairs){const o=el("option","",text);o.value=value;s.append(o);}return s;
}
const inkColors=[["#212529","Graphite"],["#1864ab","Ocean"],["#862e9c","Orchid"],["#087f5b","Jade"],["#c92a2a","Ruby"]];
const noteImage=el("input");noteImage.type="file";noteImage.accept="image/png,image/jpeg,image/webp,image/gif";
const imageLabel=label("Attach image (optional)",noteImage);
$("editor").querySelector(".actions").before(imageLabel);
async function imageForNote(o,f){
  if(!f)return [];
  if(!/^image\/(png|jpeg|webp|gif)$/.test(f.type)||f.size>M.MAX_FILE)throw Error("Choose a PNG, JPEG, GIF or WebP up to 6 MiB.");
  const bitmap=await createImageBitmap(f);bitmap.close();await tail;
  const peers=project().objects.filter(n=>n!==o&&n.asset);
  const blobs=await Promise.all(peers.map(n=>read("assets",n.asset)));
  if(blobs.reduce((sum,b)=>sum+(b?.size||0),f.size)>M.MAX_TOTAL)throw Error("Workspace asset limit is 18 MiB.");
  return [[M.id(),f]];
}
const saveEditor=$("save").onclick;
$("save").onclick=guarded(async()=>{
  const o=selected(),f=noteImage.files[0];
  if(o?.kind!=="note"||!f)return saveEditor();
  const title=$("title").value.trim(),body=$("body").value;if(!title)return $("title").focus();
  const files=await imageForNote(o,f);if(o!==selected())return;
  edit(()=>{o.asset=files[0][0];o.title=title;o.body=body;opened=null;noteImage.value="";},files);
});
function newNote(name){
  const title=field(typeof name==="string"&&name.trim()||"Untitled note",160),body=el("textarea"),photo=el("input");body.maxLength=60000;photo.type="file";photo.accept=noteImage.accept;
  const create=action("Create note",guarded(async()=>{
    if(!title.value.trim())return title.focus();create.disabled=true;
    try{const files=await imageForNote(null,photo.files[0]);$("dialog").close();addObject("note",title.value.trim(),body.value,files[0]?.[0]||null,files);}
    finally{create.disabled=false;}
  }));
  dialog("New note",label("Title",title),label("Notes",body),label("Attach image (optional)",photo),foot(create));title.select();
}
$("add").onclick=newNote;
$("noteOptions").onclick=()=>{
  const o=selected(),color=el("input"),hex=field(o.color||inkColors[0][0],7),swatches=el("div","note-swatches"),layout=pickOptions([["wide","Landscape · 1600 × 900"],["square","Square · 1080 × 1080"],["story","Story · 1080 × 1920"]]);
  color.type="color";color.value=hex.value;
  const plane=el("div","color-plane"),marker=el("span"),hue=el("input","hue-track");
  hue.type="range";hue.min=0;hue.max=360;hue.value=0;
  plane.tabIndex=0;plane.setAttribute("role","group");
  plane.setAttribute("aria-label","ความอิ่มสีและความสว่าง ใช้ปุ่มลูกศรซ้ายขวาปรับความอิ่มสี ขึ้นลงปรับความสว่าง");
  plane.append(marker);
  let saturation=0,brightness=1;
  function preview(value){
    color.value=value;hex.value=value;hex.setCustomValidity("");
    plane.style.backgroundColor="hsl("+hue.value+" 100% 50%)";
    marker.style.left=saturation*100+"%";marker.style.top=(1-brightness)*100+"%";
    marker.style.backgroundColor=value;
  }
  function syncColor(value){
    const [r,g,b]=value.slice(1).match(/../g).map(channel=>parseInt(channel,16)/255);
    const max=Math.max(r,g,b),delta=max-Math.min(r,g,b);
    if(delta){
      const sector=max===r?(g-b)/delta:max===g?2+(b-r)/delta:4+(r-g)/delta;
      hue.value=Math.round((sector*60+360)%360);
    }
    saturation=max?delta/max:0;brightness=max;preview(value);
  }
  function mixColor(){
    const sector=Number(hue.value)/60;
    const channels=[5,3,1].map(offset=>{
      const k=(offset+sector)%6;
      const amount=brightness*(1-saturation*Math.max(0,Math.min(k,4-k,1)));
      return Math.round(255*amount).toString(16).padStart(2,"0");
    });
    preview("#"+channels.join(""));
  }
  const clamp=value=>Math.min(1,Math.max(0,value));
  function place(e){
    const rect=plane.getBoundingClientRect();
    saturation=clamp((e.clientX-rect.left)/rect.width);brightness=clamp(1-(e.clientY-rect.top)/rect.height);mixColor();
  }
  plane.onpointerdown=e=>{if(e.button!==0||!e.isPrimary)return;plane.setPointerCapture(e.pointerId);place(e);};
  plane.onpointermove=e=>{if(plane.hasPointerCapture(e.pointerId))place(e);};
  plane.onkeydown=e=>{
    const step=e.shiftKey ? 0.1 : 0.01;
    const delta={ArrowRight:[step,0],ArrowLeft:[-step,0],ArrowUp:[0,step],ArrowDown:[0,-step]}[e.key];
    if(!delta)return;
    e.preventDefault();saturation=clamp(saturation+delta[0]);brightness=clamp(brightness+delta[1]);mixColor();
  };
  hue.oninput=mixColor;syncColor(hex.value);
  color.oninput=()=>syncColor(color.value);
  hex.oninput=()=>{const value=hex.value.replace(/^#/,"");if(/^[0-9a-f]{6}$/i.test(value))syncColor("#"+value);else hex.setCustomValidity("กรอกสี HEX ให้ครบ 6 หลัก");};
  for(const [value,name] of inkColors){const swatch=action("",()=>syncColor(value));swatch.style.background=value;swatch.title=name;swatch.setAttribute("aria-label",name);swatches.append(swatch);}
  const values=el("div","color-values");values.append(label("ตัวอย่างสี",color),label("รหัสสี HEX",hex));
  dialog("Image & design",plane,label("เฉดสี",hue),values,swatches,label("Poster format",layout),foot(...(o.asset?[action("Remove attached image",()=>{if(confirm("Remove this image from the note?")){$("dialog").close();edit(()=>o.asset=null);}})]:[]),
    action("Download poster PNG",guarded(async()=>{
      if(!hex.reportValidity())return;
      const c=el("canvas");c.width=layout.value==="wide"?1600:1080;c.height=layout.value==="story"?1920:layout.value==="wide"?900:1080;
      const g=c.getContext("2d");g.fillStyle=color.value;g.fillRect(0,0,c.width,c.height);
      if(o.asset){const img=await createImageBitmap(await read("assets",o.asset));const h=c.height*.52,scale=Math.max(c.width/img.width,h/img.height);g.save();g.beginPath();g.rect(0,0,c.width,h);g.clip();g.drawImage(img,(c.width-img.width*scale)/2,(h-img.height*scale)/2,img.width*scale,img.height*scale);g.restore();img.close();}
      let y=o.asset?c.height*.52+70:110;g.fillStyle=noteInk(color.value);
      function lines(value,size,limit){g.font=size+"px sans-serif";let line="";for(const ch of value){if(ch==="\n"||g.measureText(line+ch).width>c.width-96){g.fillText(line,48,y);y+=size*1.3;line="";if(y>limit)return;}if(ch!=="\n")line+=ch;}g.fillText(line,48,y);y+=size*1.4;}
      lines(o.title,54,c.height-100);if(y<c.height-30)lines(o.body,30,c.height-30);
      saveBlob(await new Promise(resolve=>c.toBlob(resolve)),o.title+".png");
    })),action("ใช้สีนี้",()=>{if(!hex.reportValidity())return;$("dialog").close();edit(()=>o.color=color.value);})));
};
$("connectNote").onclick=()=>{
  const o=selected(),others=project().objects.filter(n=>n!==o&&n.kind==="note"),target=pickOptions(others.map(n=>[n.id,n.title])),head=pickOptions([["end","Forward →"],["start","Reverse ←"],["both","Both ↔"],["none","Line —"]]);
  const links=o.links||[];const update=()=>head.value=links.find(l=>l.to===target.value)?.head||"end";target.onchange=update;update();
  const add=action("Save arrow",()=>{$("dialog").close();edit(()=>{o.links=[...links.filter(l=>l.to!==target.value),{to:target.value,head:head.value}];});});add.disabled=!others.length;
  dialog("Mind map arrows",label("Connect to note",target),label("Arrowheads",head),add,...links.map(l=>action("Remove arrow · "+others.find(n=>n.id===l.to)?.title,()=>{$("dialog").close();edit(()=>o.links=links.filter(x=>x!==l));})));
};
function drawWires(){
  const svg=$("wires");svg.replaceChildren();if(project().view.tab!=="canvas")return;
  const cards=new Map([...$("world").children].map(n=>[n.dataset.id,n]));
  function shape(tag,attrs){const n=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);svg.append(n);}
  for(const o of project().objects)for(const l of o.links||[]){
    const a=cards.get(o.id),b=cards.get(l.to);if(!a||!b)continue;
    const center=n=>[n.offsetLeft+n.offsetWidth/2,n.offsetTop+n.offsetHeight/2];
    const [ax,ay]=center(a),[bx,by]=center(b),dx=bx-ax,dy=by-ay;if(!dx&&!dy)continue;
    const factor=n=>Math.min(n.offsetWidth/2/Math.abs(dx||1e-6),n.offsetHeight/2/Math.abs(dy||1e-6));
    const x=ax+dx*factor(a),y=ay+dy*factor(a),u=bx-dx*factor(b),v=by-dy*factor(b);
    shape("line",{x1:x,y1:y,x2:u,y2:v,stroke:"currentColor","stroke-width":2});
    const tip=(px,py,angle)=>shape("path",{d:"M0 0 L-13 -6 L-13 6 Z",fill:"currentColor",transform:"translate("+px+" "+py+") rotate("+angle+")"});
    const deg=Math.atan2(dy,dx)*180/Math.PI;if(["end","both"].includes(l.head))tip(u,v,deg);if(["start","both"].includes(l.head))tip(x,y,deg+180);
  }
}

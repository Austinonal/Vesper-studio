"use strict";
function textLab(){
  const mode=el("select"),input=el("textarea"),out=el("textarea"),hint=el("p");
  input.rows=6;out.rows=6;out.readOnly=true;
  input.value=selected()?.body||"";
  const words=s=>[...new Intl.Segmenter(undefined,{granularity:"word"}).segment(s)].filter(x=>x.isWordLike).length;
  const tools={
    "Format JSON":s=>JSON.stringify(JSON.parse(s),null,2),
    "Minify JSON":s=>JSON.stringify(JSON.parse(s)),
    "Remove duplicate lines":s=>[...new Set(s.split(/\r?\n/))].join("\n"),
    "Sort lines":s=>s.split(/\r?\n/).sort((a,b)=>a.localeCompare(b)).join("\n"),
    "Clean whitespace":s=>s.split(/\r?\n/).map(line=>line.trim().replace(/[ \t]+/g," ")).join("\n").replace(/\n{3,}/g,"\n\n").trim(),
    "Word and character count":s=>words(s)+" words\n"+[...new Intl.Segmenter().segment(s)].length+" characters\n"+new TextEncoder().encode(s).length+" UTF-8 bytes",
    "Encode Base64":s=>btoa(Array.from(new TextEncoder().encode(s),b=>String.fromCharCode(b)).join("")),
    "Decode Base64":s=>new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0))),
    "Encode URL component":encodeURIComponent,"Decode URL component":decodeURIComponent,
    "SHA-256 fingerprint":async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("")
  };
  for(const name of Object.keys(tools))mode.append(el("option","",name));
  const save=action("Save result as note",()=>{if(!out.value||out.value.length>60000)return;$("dialog").close();addObject("note",mode.value,out.value);});
  const next=action("Use result as input",()=>{input.value=out.value;invalidate();});
  let version=0;
  function invalidate(){version++;out.value="";hint.textContent="";save.disabled=next.disabled=true;}
  invalidate();input.maxLength=60000;input.oninput=mode.onchange=invalidate;
  const run=action("Run tool",async()=>{invalidate();const current=version;try{const result=await tools[mode.value](input.value);if(current!==version)return;out.value=result;next.disabled=result.length>60000;save.disabled=!result||next.disabled;if(next.disabled)hint.textContent="Result exceeds the 60,000-character note limit. Select the output to copy it.";}catch(e){hint.textContent=e.message;}});
  hint.setAttribute("role","status");dialog("Text & data",label("Operation",mode),label("Input",input),run,label("Result",out),hint,next,save);
}
function toolShelf(){
  dialog("Studio tools",action("Trela View · เปิดเว็บและดูวิดีโอ",vesperView),action("PDF reader · แปลและสรุปรายหน้า",pdfReader),action("Project copilot · สั่งงานโปรเจกต์",copilot),action("Image workshop · ปรับภาพ",mediaLab),action("Text & data · แปลงข้อความ",textLab),action("QR & comparison · สร้าง QR และเทียบข้อความ",ossLab));
}
$("toolShelf").onclick=toolShelf;

function viewTarget(text){
  const raw=text.trim();
  if(!raw)throw Error("ใส่ลิงก์หรือคำค้นก่อน");
  if(!/^[a-z][a-z\d+.-]*:/i.test(raw)&&!/^\S+\.\S+$/.test(raw)){
    return {url:"https://www.youtube.com/results?search_query="+encodeURIComponent(raw),search:true};
  }
  const u=new URL(/^[a-z][a-z\d+.-]*:/i.test(raw)?raw:"https://"+raw);
  if(u.protocol!=="https:"||u.username||u.password)throw Error("ใช้ลิงก์ https:// ที่ไม่มีข้อมูลเข้าสู่ระบบ");
  const youtube=["youtube.com","www.youtube.com","m.youtube.com","youtu.be","www.youtube-nocookie.com"].includes(u.hostname);
  const id=u.hostname==="youtu.be"?u.pathname.slice(1):u.pathname==="/watch"?u.searchParams.get("v"):u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)\/?$/)?.[1];
  if(youtube&&/^[\w-]{11}$/.test(id||""))return {url:u.href,video:id};
  return {url:u.href,external:youtube};
}
function dashIndex(b){
  // Reads the ftyp+moov init segment and the sidx segment table that YouTube's DASH MP4 files start with.
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
  for(let p=0;p+8<=b.length;){
    let size=v.getUint32(p);const type=String.fromCharCode(...b.subarray(p+4,p+8));
    if(size===1)size=Number(v.getBigUint64(p+8));
    if(size<8)break;
    if(type==="sidx"){
      if(p+size>b.length)return p+size;
      const ver=b[p+8],scale=v.getUint32(p+16);let q=p+20;
      let t=ver?Number(v.getBigUint64(q)):v.getUint32(q),at=p+size+(ver?Number(v.getBigUint64(q+8)):v.getUint32(q+4));
      q+=ver?16:8;const count=v.getUint16(q+2),segments=[];q+=4;
      for(let i=0;i<count;i++,q+=12){
        const bytes=v.getUint32(q)&0x7fffffff,d=v.getUint32(q+4);
        segments.push({from:at,to:at+bytes-1,start:t/scale,end:(t+d)/scale});at+=bytes;t+=d;
      }
      if(!segments.length)break;
      return {init:b.slice(0,p),segments};
    }
    p+=size;
  }
  throw Error("No DASH index");
}
async function dashPlay(video,tracks,at,signal,fail){
  const get=async(src,a,b)=>{const r=await fetch(src,{headers:{Range:"bytes="+a+"-"+b},signal});if(!r.ok)throw Error("Stream "+r.status);return new Uint8Array(await r.arrayBuffer());};
  const ms=new MediaSource();video.src=URL.createObjectURL(ms);
  await new Promise(ok=>ms.addEventListener("sourceopen",ok,{once:true}));URL.revokeObjectURL(video.src);
  const wait=(sb,run)=>new Promise((ok,no)=>{sb.addEventListener("updateend",ok,{once:true});sb.addEventListener("error",no,{once:true});run();});
  const parts=await Promise.all(tracks.map(async t=>{
    let head=await get(t.src,0,65535),index=dashIndex(head);
    if(typeof index==="number")index=dashIndex(head=await get(t.src,0,index-1));
    if(typeof index==="number")throw Error("No DASH index");
    return {...index,src:t.src,type:t.type};
  }));
  if(signal.aborted)return;
  const bufs=parts.map(t=>({...t,sb:ms.addSourceBuffer(t.type)}));
  ms.duration=Math.max(...bufs.map(t=>t.segments.at(-1).end));
  for(const t of bufs)await wait(t.sb,()=>t.sb.appendBuffer(t.init));
  video.currentTime=at;
  let busy=false;
  async function pump(){
    if(busy||signal.aborted)return;busy=true;
    try{
      for(let more=true;more&&!signal.aborted;){
        more=false;let done=0;const now=video.currentTime;
        for(const t of bufs){
          const r=t.sb.buffered;let end=now;
          for(let i=0;i<r.length;i++)if(r.start(i)<=now+0.3&&r.end(i)>=now)end=r.end(i);
          const seg=t.segments.find(s=>s.end>end+0.1);
          if(!seg){done++;continue;}
          if(seg.start>now+30)continue;
          if(r.length&&r.start(0)<now-60)await wait(t.sb,()=>t.sb.remove(0,now-30));
          const data=await get(t.src,seg.from,seg.to);
          if(signal.aborted)return;
          await wait(t.sb,()=>t.sb.appendBuffer(data));more=true;
        }
        if(done===bufs.length&&ms.readyState==="open")ms.endOfStream();
      }
    }catch(error){if(!signal.aborted)fail(error);}
    finally{busy=false;}
  }
  for(const name of ["timeupdate","seeking","play"])video.addEventListener(name,pump,{signal});
  pump();
}
function vesperView(initial){
  const local=location.origin==="http://127.0.0.1:48731";
  const root=el("div","vv"),bar=el("form","vv-bar"),logo=el("button","vv-logo"),box=el("span","vv-search"),input=field("",2048),go=el("button","primary","ค้นหา");
  logo.type="button";logo.append(el("b","","▶"),"หน้าแรก");logo.setAttribute("aria-label","หน้าแรก Trela View");
  input.type="search";input.placeholder="ค้นหา หรือวางลิงก์วิดีโอ/เว็บไซต์";input.setAttribute("aria-label",input.placeholder);
  box.append(input,go);bar.append(logo,box);
  const status=el("p","vv-status"),grid=el("div","vv-grid"),watch=el("div","vv-watch"),main=el("div","vv-main"),side=el("div","vv-side");
  status.setAttribute("role","status");
  const screen=el("div","view-screen"),tools=el("div","vv-tools"),quality=el("select"),outside=el("a","","เปิดบน YouTube ↗"),title=el("h3"),meta=el("p","vv-meta");
  quality.setAttribute("aria-label","คุณภาพวิดีโอ");outside.target="_blank";outside.rel="noopener noreferrer";
  const keep=action("เก็บใน Karakeep",async()=>{
    const url=outside.href,token=request;
    if(!confirm("บันทึกลิงก์นี้ไปยังเซิร์ฟเวอร์ Karakeep ของคุณ?\n"+url))return;
    keep.disabled=true;feedback.textContent="กำลังบันทึก…";
    try{
      const response=await fetch("/api/karakeep",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url})});
      if(token!==request)return;
      if(response.status===503)throw Error("ตั้งค่า KARAKEEP_URL และ KARAKEEP_API_KEY แล้วเปิด Trela ใหม่");
      if(!response.ok)throw Error("บันทึกไม่สำเร็จ ตรวจสอบเซิร์ฟเวอร์และคีย์ Karakeep");
      feedback.textContent="เก็บใน Karakeep แล้ว";
    }catch(e){if(token===request){feedback.textContent=e.message;keep.disabled=false;}}
  }),feedback=el("span");
  feedback.setAttribute("role","status");keep.hidden=!local;
  tools.append(quality,outside,keep,feedback);main.append(screen,title,tools,meta);watch.append(main,side);watch.hidden=true;
  root.append(bar,status,grid,watch);
  let request=0,rows=[],stop=()=>{};
  const card=(row,compact)=>{
    const b=el("button","vv-card"+(compact?" compact":"")),thumb=el("span","vv-thumb"),img=el("img"),text=el("span","vv-text");
    b.type="button";img.alt="";img.loading="lazy";img.src="https://i.ytimg.com/vi/"+row.id+"/mqdefault.jpg";thumb.append(img);
    if(row.duration)thumb.append(el("span","vv-time",row.duration));
    text.append(el("strong","",row.title),el("span","",row.channel||""),el("span","",[row.views,row.published].filter(Boolean).join(" · ")));
    b.append(thumb,text);b.onclick=()=>play(row);return b;
  };
  const clean=list=>list.filter(r=>/^[\w-]{11}$/.test(r?.id)&&typeof r.title==="string").map(r=>({id:r.id,title:r.title,...Object.fromEntries(["channel","duration","views","published"].map(k=>[k,typeof r[k]==="string"?r[k]:""]))}));
  const find=async q=>{const r=await fetch("/api/video-search?q="+encodeURIComponent(q),{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();return clean(await r.json());};
  const fillSide=id=>{side.replaceChildren(el("h4","","ถัดไป"),...rows.filter(r=>r.id!==id).map(r=>card(r,true)));};
  function home(){request++;stop();watch.hidden=true;grid.hidden=false;}
  async function search(q){
    home();const token=request;grid.replaceChildren();
    if(!local){status.textContent="เปิด Start Trela.cmd ในโฟลเดอร์ที่แตก ZIP เพื่อค้นหาและเลือกคลิปใน Trela View";return;}
    status.textContent="กำลังค้นหาใน YouTube…";
    try{
      const found=await find(q);if(token!==request)return;
      rows=found;grid.replaceChildren(...rows.map(r=>card(r)));localStorage.setItem("vesper-view-query",q);
      status.textContent=rows.length?"":"ไม่พบคลิป ลองเปลี่ยนคำค้น";
    }catch{if(token===request)status.textContent="โหลดผลค้นหาจาก YouTube ไม่สำเร็จ ลองอีกครั้ง";}
  }
  function open(kind){keep.disabled=false;feedback.textContent="";outside.textContent=kind==="site"?"เปิดในแท็บใหม่ ↗":"เปิดบน YouTube ↗";request++;stop();grid.hidden=true;watch.hidden=false;watch.classList.toggle("site",kind==="site");screen.replaceChildren();title.textContent=meta.textContent="";quality.hidden=true;return request;}
  function start(clip,rep,at,autoplay){
    stop();
    const video=el("video"),ctl=new AbortController();video.controls=true;video.playsInline=true;screen.replaceChildren(video);
    stop=()=>{ctl.abort();video.removeAttribute("src");video.load();stop=()=>{};};
    const fail=()=>{
      if(ctl.signal.aborted)return;
      if(rep&&clip.muxed){start(clip,null,video.currentTime||at,true);status.textContent="สลับเป็นสตรีมสำรอง (คุณภาพต่ำกว่า)";return;}
      stop();const retry=action("ลองโหลดคลิปอีกครั้ง",()=>start(clip,rep,at,true));screen.replaceChildren(retry);
      status.textContent="โหลดสตรีมไม่ได้ ลองอีกครั้งหรือเปิดคลิปบน YouTube";
    };
    video.onerror=fail;
    if(rep&&clip.audio&&window.MediaSource)dashPlay(video,[rep,clip.audio],at,ctl.signal,fail).catch(fail);
    else{video.src=clip.muxed;video.currentTime=at;}
    if(autoplay)video.play().catch(()=>{});
    status.textContent="";
    return video;
  }
  async function play(row){
    const token=open("video");
    title.textContent=row.title;meta.textContent=[row.channel,row.views,row.published].filter(Boolean).join(" · ");
    outside.href="https://youtu.be/"+row.id;fillSide(row.id);screen.scrollIntoView?.({block:"nearest"});
    if(location.protocol==="file:"){
      const link=outside.cloneNode(true);link.textContent="เปิดคลิปบน YouTube ↗";screen.replaceChildren(link);
      status.textContent="ไฟล์ HTML ที่เปิดตรงจากเครื่องไม่มีที่อยู่เว็บให้ YouTube ตรวจสอบ หากต้องการดูที่นี่ ให้เปิด Start Trela.cmd";return;
    }
    if(!local){
      const frame=el("iframe");frame.title="เครื่องเล่น YouTube";frame.setAttribute("sandbox","allow-scripts allow-same-origin allow-presentation");
      frame.allow="encrypted-media; fullscreen; picture-in-picture";frame.allowFullscreen=true;frame.referrerPolicy="strict-origin-when-cross-origin";
      frame.src="https://www.youtube-nocookie.com/embed/"+row.id;screen.append(frame);return;
    }
    status.textContent="กำลังเตรียมวิดีโอ…";
    let clip;
    try{const r=await fetch("/api/clip/"+row.id,{headers:{"X-Trela":"view"}});if(!r.ok)throw Error();clip=await r.json();}
    catch{
      if(token!==request)return;
      screen.replaceChildren(action("ลองโหลดคลิปอีกครั้ง",()=>play(row)));status.textContent="โหลดสตรีมไม่ได้ ลองอีกครั้งหรือเปิดคลิปบน YouTube";return;
    }
    if(token!==request)return;
    if(!row.title){title.textContent=clip.title;meta.textContent=clip.channel;}
    if(!rows.some(r=>r.id!==row.id)&&clip.title)find(clip.title).then(found=>{if(token===request){rows=found;fillSide(row.id);}}).catch(()=>{});
    const saved=Number(localStorage.getItem("vesper-view-quality"))||1080;
    const reps=clip.video||[],rep=reps.find(r=>r.height<=saved)||reps.at(-1);
    quality.replaceChildren(...reps.map((r,i)=>new Option(r.height+"p"+(r.fps>30?r.fps:"")+(i?"":" HD"),i)));
    quality.hidden=!reps.length;quality.value=reps.indexOf(rep);
    let video=start(clip,rep,0,true);
    quality.onchange=()=>{const next=reps[quality.value];localStorage.setItem("vesper-view-quality",next.height);video=start(clip,next,video.currentTime,!video.paused);};
  }
  function site(url){
    open("site");
    const frame=el("iframe");frame.title="หน้าเว็บ "+new URL(url).hostname;frame.setAttribute("sandbox","allow-scripts allow-forms");
    frame.referrerPolicy="strict-origin-when-cross-origin";frame.src=url;screen.append(frame);
    outside.href=url;title.textContent=new URL(url).hostname;
    status.textContent="หากเว็บไซต์จำกัดการแสดงบนจอนี้ ให้เปิดในแท็บใหม่";
  }
  bar.onsubmit=e=>{
    e.preventDefault();let target;
    try{target=viewTarget(input.value);}catch(error){status.textContent=error.message;return;}
    if(target.search)search(input.value.trim());
    else if(target.video)play({id:target.video,title:""});
    else if(target.external){Object.assign(el("a"),{href:target.url,target:"_blank",rel:"noopener noreferrer"}).click();status.textContent="เปิดในแท็บใหม่เพื่อเลือกคลิป แล้วนำลิงก์คลิปกลับมาดูบนจอนี้";}
    else site(target.url);
  };
  logo.onclick=()=>{home();status.textContent=rows.length?"":"ค้นหาคลิปหรือวางลิงก์";};
  dialog("Trela View",root);input.focus();
  const first=typeof initial==="string"&&initial.trim(),last=localStorage.getItem("vesper-view-query");
  if(first){input.value=first;bar.requestSubmit();}
  else if(local&&last){input.value=last;search(last);}else status.textContent="ค้นหาคลิปหรือวางลิงก์";
  $("dialog").addEventListener("close",()=>{request++;stop();screen.replaceChildren();},{once:true});
}
$("quickView").onclick=vesperView;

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
  dialog("Studio tools",action("Vesper View · เปิดเว็บและดูวิดีโอ",vesperView),action("PDF reader · แปลและสรุปรายหน้า",pdfReader),action("Project copilot · สั่งงานโปรเจกต์",copilot),action("Image workshop · ปรับภาพ",mediaLab),action("Text & data · แปลงข้อความ",textLab),action("QR & comparison · สร้าง QR และเทียบข้อความ",ossLab));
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
function vesperView(){
  const form=el("form","view-address"),input=field("",2048),go=el("button","primary","เปิด"),screen=el("div","view-screen");
  const outside=el("a","","เปิดในแท็บใหม่ ↗"),status=el("p");
  input.placeholder="ลิงก์เว็บไซต์ ลิงก์วิดีโอ หรือคำค้น YouTube";input.setAttribute("aria-label",input.placeholder);
  outside.target="_blank";outside.rel="noopener noreferrer";outside.hidden=true;status.setAttribute("role","status");
  screen.textContent="วางลิงก์เพื่อเปิดบนจอนี้";form.append(input,go);
  const results=el("div","view-results");
  let request=0;
  form.onsubmit=async e=>{
    e.preventDefault();let target;
    const token=++request;
    try{target=viewTarget(input.value);}catch(error){status.textContent=error.message;return;}
    outside.href=target.url;outside.hidden=false;screen.replaceChildren();
    results.replaceChildren();screen.hidden=false;
    if(target.search){
      screen.hidden=true;
      if(location.origin!=="http://127.0.0.1:48731"){
        status.textContent="เปิด Start Vesper.cmd ในโฟลเดอร์ที่แตก ZIP เพื่อค้นหาและเลือกคลิปใน Vesper View";return;
      }
      status.textContent="กำลังค้นหาใน YouTube…";
      try{
        const response=await fetch("/api/video-search?q="+encodeURIComponent(input.value.trim()),{signal:AbortSignal.timeout(15000)});
        if(!response.ok)throw Error();
        const rows=await response.json();if(token!==request)return;
        for(const row of rows){
          if(!/^[\w-]{11}$/.test(row.id)||typeof row.title!=="string")continue;
          const clip=viewTarget("https://youtu.be/"+row.id);
          const button=action(row.title,()=>{
            screen.hidden=false;show(clip);
            status.textContent=row.title+" · หากเล่นใน Vesper ไม่ได้ ให้กดดูบน YouTube ที่รายการคลิป";
            screen.scrollIntoView({block:"nearest"});
          });
          const img=el("img");img.alt="";img.loading="lazy";img.src="https://i.ytimg.com/vi/"+row.id+"/mqdefault.jpg";
          const watch=el("a","","ดูบน YouTube ↗");
          watch.href=clip.url;watch.target="_blank";watch.rel="noopener noreferrer";
          watch.setAttribute("aria-label","ดู "+row.title+" บน YouTube");
          const item=el("div","view-result");button.prepend(img);item.append(button,watch);results.append(item);
        }
        status.textContent=results.childElementCount?"เลือกคลิปเพื่อดูบนจอนี้":"ไม่พบคลิป ลองเปลี่ยนคำค้น";
      }catch{if(token===request)status.textContent="โหลดผลค้นหาจาก YouTube ไม่สำเร็จ ลองอีกครั้งหรือเปิดในแท็บใหม่";}
      return;
    }
    if(target.external){
      screen.textContent="หน้า YouTube";
      status.textContent="เปิดในแท็บใหม่เพื่อเลือกคลิป แล้วนำลิงก์คลิปกลับมาดูบนจอนี้";outside.click();return;
    }
    show(target);
  };
  function show(target){
    screen.replaceChildren();outside.href=target.url;
    if(target.video&&location.protocol==="file:"){
      screen.textContent="เปิดคลิปบน YouTube ↗";const link=outside.cloneNode(true);link.textContent=screen.textContent;screen.replaceChildren(link);
      status.textContent="ไฟล์ HTML ที่เปิดตรงจากเครื่องไม่มีที่อยู่เว็บให้ YouTube ตรวจสอบ หากต้องการดูที่นี่ ให้เปิด Start Vesper.cmd";return;
    }
    const frame=el("iframe");frame.title=target.video?"เครื่องเล่น YouTube":"หน้าเว็บ "+new URL(target.url).hostname;
    frame.setAttribute("sandbox",target.video?"allow-scripts allow-same-origin allow-presentation":"allow-scripts allow-forms");
    frame.allow="encrypted-media; fullscreen; picture-in-picture";frame.allowFullscreen=true;
    frame.referrerPolicy="strict-origin-when-cross-origin";
    frame.src=target.video?"https://www.youtube-nocookie.com/embed/"+target.video:target.url;
    screen.append(frame);
    if(target.video&&location.origin==="http://127.0.0.1:48731"){
      const direct=action("เล่นแบบไม่มีโฆษณา",async()=>{
        direct.disabled=true;status.textContent="กำลังเตรียมวิดีโอ…";
        try{
          const response=await fetch("/api/clip/"+target.video,{headers:{"X-Vesper":"view"}});
          if(!response.ok)throw Error();
          const {url,audio}=await response.json();if(!frame.isConnected)return;
          const video=el("video");video.controls=true;video.playsInline=true;
          video.onerror=()=>{screen.replaceChildren(frame,direct);status.textContent="เล่นสตรีมนี้ไม่ได้ ใช้เครื่องเล่น YouTube ได้ด้านบน";};
          video.src=url;screen.replaceChildren(video);status.textContent="เครื่องเล่น Vesper";
          if(audio){
            const sound=el("audio");sound.src=audio;video.after(sound);
            video.onplaying=()=>{sound.currentTime=video.currentTime;sound.play().catch(()=>video.pause());};
            video.onpause=video.onwaiting=()=>sound.pause();
            video.onseeked=()=>{sound.currentTime=video.currentTime;};
            video.onvolumechange=()=>{sound.volume=video.volume;sound.muted=video.muted;};
            video.onratechange=()=>{sound.playbackRate=video.playbackRate;};
            sound.onerror=video.onerror;
          }
          video.play().catch(()=>{});
        }catch{if(frame.isConnected)status.textContent="คลิปนี้ยังเปิดแบบไม่มีโฆษณาไม่ได้ ใช้เครื่องเล่น YouTube ด้านบนได้";}
        finally{direct.disabled=false;}
      });
      screen.append(direct);
    }
    status.textContent=target.video&&location.protocol==="file:"?"หากคลิปไม่เล่น ให้เปิด Vesper ผ่าน Start Vesper.cmd หรือดูในแท็บใหม่":"หากเว็บไซต์หรือเจ้าของคลิปจำกัดการแสดงบนจอนี้ ให้เปิดในแท็บใหม่";
  };
  dialog("Vesper View",form,screen,status,results,outside);input.focus();
  $("dialog").addEventListener("close",()=>{request++;screen.replaceChildren();},{once:true});
}
$("quickView").onclick=vesperView;

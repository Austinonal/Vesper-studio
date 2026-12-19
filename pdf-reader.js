"use strict";
function pdfModuleURL(encoded){
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes],{type:"text/javascript"}));
}
let pdfRuntime;
function loadPdfRuntime(){
  if(!pdfRuntime)pdfRuntime=import(new URL("vendor/pdf.min.mjs",document.baseURI).href).then(lib=>{
    lib.GlobalWorkerOptions.workerSrc=new URL("vendor/pdf.worker.min.mjs",document.baseURI).href;
    return lib;
  }).catch(e=>{pdfRuntime=null;throw e;});
  return pdfRuntime;
}
function pagePassages(text){
  const sentences=Array.from(new Intl.Segmenter(undefined,{granularity:"sentence"}).segment(text),s=>s.segment.trim()).filter(Boolean);
  const words=s=>Array.from(new Intl.Segmenter(undefined,{granularity:"word"}).segment(s.toLowerCase())).filter(w=>w.isWordLike&&w.segment.length>2).map(w=>w.segment);
  const counts=new Map(),terms=sentences.map(s=>new Set(words(s)));
  for(const set of terms)for(const w of set)counts.set(w,(counts.get(w)||0)+1);
  const ranked=terms.map((set,i)=>({i,score:[...set].reduce((n,w)=>n+Math.log1p(counts.get(w)),0)/Math.sqrt(set.size||1)})).sort((a,b)=>b.score-a.score);
  const important=new Set(ranked.slice(0,Math.min(3,Math.max(1,Math.ceil(sentences.length/3)))).map(r=>r.i));
  return {sentences,important,summary:sentences.filter((_,i)=>important.has(i)).join(" ")};
}
async function pdfPageEditor(file,number,name){
  // Detects text runs and images on one page; edits are flattened onto a PNG because rewriting PDF content streams needs a font-embedding PDF writer.
  const lib=await loadPdfRuntime(),task=lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,useSystemFonts:true});
  const base=el("canvas"),items=[];
  try{
    const page=await (await task.promise).getPage(number),vp=page.getViewport({scale:2});
    base.width=Math.ceil(vp.width);base.height=Math.ceil(vp.height);
    await page.render({canvas:base,canvasContext:base.getContext("2d"),viewport:vp}).promise;
    for(const it of (await page.getTextContent()).items){
      if(!it.str?.trim())continue;
      const m=lib.Util.transform(vp.transform,it.transform),size=Math.hypot(m[2],m[3]);
      if(size>=2)items.push({kind:"text",text:it.str,x:m[4],y:m[5]-size,w:it.width*vp.scale,h:size*1.25,size});
    }
    const ops=await page.getOperatorList(),O=lib.OPS,stack=[];let ctm=[1,0,0,1,0,0];
    ops.fnArray.forEach((fn,i)=>{
      const a=ops.argsArray[i];
      if(fn===O.save||fn===O.paintFormXObjectBegin){stack.push(ctm);if(fn===O.paintFormXObjectBegin&&a?.[0])ctm=lib.Util.transform(ctm,a[0]);}
      else if(fn===O.restore||fn===O.paintFormXObjectEnd)ctm=stack.pop()||ctm;
      else if(fn===O.transform)ctm=lib.Util.transform(ctm,a);
      else if(fn===O.paintImageXObject||fn===O.paintInlineImageXObject||fn===O.paintImageMaskXObject){
        const m=lib.Util.transform(vp.transform,ctm),xs=[0,m[0],m[2],m[0]+m[2]].map(v=>v+m[4]),ys=[0,m[1],m[3],m[1]+m[3]].map(v=>v+m[5]);
        const x=Math.max(0,Math.min(...xs)),y=Math.max(0,Math.min(...ys)),w=Math.min(base.width,Math.max(...xs))-x,h=Math.min(base.height,Math.max(...ys))-y;
        if(w>=8&&h>=8)items.push({kind:"image",x,y,w,h});
      }
    });
  }finally{task.destroy();}
  const W=base.width,H=base.height,ctx=base.getContext("2d",{willReadFrequently:true});
  const wrap=el("div","pdf-edit"),mode=el("select"),info=el("p");info.setAttribute("role","status");
  for(const [text,value] of [["แก้ข้อความ","text"],["ย้าย / ลบองค์ประกอบ","move"]])mode.add(new Option(text,value));
  const place=(n,x,y)=>{n.style.left=x/W*100+"%";n.style.top=y/H*100+"%";};
  let chosen=null;
  function add(it){
    const n=el("div","pdf-el "+it.kind);it.node=n;it.nx=it.x;it.ny=it.y;n.tabIndex=0;place(n,it.x,it.y);
    const [r,g,b]=ctx.getImageData(Math.max(0,Math.floor(it.x)-2),Math.max(0,Math.floor(it.y)-2),1,1).data;it.bg=`rgb(${r},${g},${b})`;
    n.style.setProperty("--bg",it.bg);n.style.height=it.h/H*100+"%";
    if(it.kind==="text"){n.textContent=it.text;n.style.minWidth=it.w/W*100+"%";n.style.fontSize=it.size/W*100+"cqw";n.oninput=()=>n.classList.add("changed");n.setAttribute("aria-label","ข้อความ: "+it.text);}
    else{n.style.width=it.w/W*100+"%";n.setAttribute("aria-label","รูปภาพ");}
    n.onfocus=()=>{chosen?.node.classList.remove("chosen");chosen=it;n.classList.add("chosen");};
    n.onpointerdown=e=>{
      if(mode.value!=="move")return;e.preventDefault();n.focus();n.setPointerCapture(e.pointerId);
      const box=wrap.getBoundingClientRect(),sx=e.clientX,sy=e.clientY,ox=it.nx,oy=it.ny;
      n.onpointermove=m=>{it.nx=ox+(m.clientX-sx)*W/box.width;it.ny=oy+(m.clientY-sy)*H/box.height;place(n,it.nx,it.ny);mark(it);};
      n.onpointerup=()=>{n.onpointermove=n.onpointerup=null;};
    };
    wrap.append(n);items.includes(it)||items.push(it);
  }
  function mark(it){
    if(it.hole||it.added)return it.node.classList.add("changed");
    it.node.classList.add("changed");it.hole=el("div","pdf-hole");place(it.hole,it.x,it.y);
    Object.assign(it.hole.style,{width:it.w/W*100+"%",height:it.h/H*100+"%",background:it.bg});wrap.insertBefore(it.hole,base.nextSibling);
    if(it.kind==="image"){const crop=el("canvas");crop.width=it.w;crop.height=it.h;crop.getContext("2d").drawImage(base,it.x,it.y,it.w,it.h,0,0,it.w,it.h);it.node.style.backgroundImage=`url(${crop.toDataURL()})`;}
  }
  function remove(){if(!chosen)return;chosen.deleted=true;if(!chosen.added)mark(chosen);chosen.node.remove();chosen=null;}
  wrap.append(base);for(const it of [...items])add(it);
  wrap.onkeydown=e=>{if(mode.value==="move"&&(e.key==="Delete"||e.key==="Backspace"))remove();};
  mode.onchange=()=>{wrap.classList.toggle("moving",mode.value==="move");for(const it of items)if(it.kind==="text")it.node.contentEditable=mode.value==="text"?"plaintext-only":"false";};mode.onchange();
  const addText=action("เพิ่มข้อความ",()=>{const it={kind:"text",text:"ข้อความใหม่",x:W*.1,y:H*.1,w:0,h:28,size:24,added:true};add(it);mark(it);mode.onchange();it.node.focus();});
  const del=action("ลบที่เลือก",remove);
  function flatten(){
    const out=el("canvas");out.width=W;out.height=H;const c=out.getContext("2d");c.drawImage(base,0,0);
    const changed=items.filter(it=>it.node.classList.contains("changed")||it.deleted);
    for(const it of changed)if(!it.added){c.fillStyle=it.bg;c.fillRect(it.x-1,it.y-1,it.w+2,it.h+2);}
    for(const it of changed){
      if(it.deleted)continue;
      if(it.kind==="image")c.drawImage(base,it.x,it.y,it.w,it.h,it.nx,it.ny,it.w,it.h);
      else{c.fillStyle="#111";c.font=it.size+"px "+getComputedStyle(document.body).fontFamily;c.textBaseline="alphabetic";c.fillText(it.node.textContent,it.nx,it.ny+it.size);}
    }
    return new Promise(ok=>out.toBlob(ok,"image/png"));
  }
  const filename=name.replace(/\.pdf$/i,"").slice(0,120)+"-p"+number+"-edited.png";
  const download=action("ดาวน์โหลด PNG",guarded(async()=>saveBlob(await flatten(),filename)));
  const board=action("บันทึกหน้าที่แก้ลงกระดาน",guarded(async()=>{
    const blob=await flatten(),pid=state.active;
    if(blob.size>M.MAX_FILE)throw Error("ภาพหน้านี้ใหญ่เกิน 6 MiB ใช้ดาวน์โหลด PNG แทน");
    await tail;const files=await Promise.all(project().objects.filter(o=>o.asset).map(o=>read("assets",o.asset)));
    if(files.reduce((t,b)=>t+(b?.size||0),blob.size)>M.MAX_TOTAL)throw Error("Workspace asset limit is 18 MiB.");
    if(state.active!==pid)throw Error("Workspace changed. Save the page again.");
    const id=M.id();$("dialog").close();addObject("file",filename,"แก้จาก "+name+" · หน้า "+number,id,[[id,blob]]);
  }));
  const texts=items.filter(it=>it.kind==="text").length;
  info.textContent="พบข้อความ "+texts+" ชิ้น และรูปภาพ "+(items.length-texts)+" ชิ้น · พิมพ์ทับข้อความเพื่อแก้ หรือสลับเป็นโหมดย้าย/ลบ";
  const bar=el("div","pdf-controls");bar.append(label("โหมด",mode),addText,del,board,download);
  const host=el("div");host.append(bar,info,wrap);return host;
}
function pdfReader(){
  const chooser=el("input");chooser.type="file";chooser.accept=".pdf,application/pdf";
  const langs=[["en","English"],["th","ไทย"],["ja","日本語"],["zh","中文"],["fr","Français"],["de","Deutsch"],["es","Español"]];
  const source=pickOptions(langs),target=pickOptions(langs);target.value="th";
  const status=el("p"),nav=el("div","pdf-controls"),pane=el("section","pdf-content"),controls=el("div","pdf-controls");
  status.setAttribute("role","status");const position=el("output");
  let pages=[],index=0,name="",loading=null,generation=0,job=null,pdf=null,current=null,editing=false;
  const leave=()=>!pane.querySelector(".pdf-edit .changed")||confirm("ทิ้งการแก้ไขในหน้านี้?");
  const back=action("‹ ก่อนหน้า",()=>{if(leave()){index--;show();}}),forward=action("ถัดไป ›",()=>{if(leave()){index++;show();}});
  const edit=action("แก้ไของค์ประกอบในหน้านี้",()=>{if(leave()){editing=!editing;show();}});
  const layout=action("PDFMathTranslate · แปลเป็น PDF",async()=>{
    if(!confirm("ส่งข้อความใน PDF ฉบับนี้ให้ Google แปลผ่าน pdf2zh และดาวน์โหลดสำเนาที่คงรูปหน้าเดิม?"))return;
    const token=generation;
    layout.disabled=translate.disabled=source.disabled=target.disabled=chooser.disabled=use.disabled=true;
    status.textContent="กำลังแปลด้วย PDFMathTranslate… โปรดเปิดหน้าต่างนี้ไว้";
    try{
      const response=await fetch("/api/pdf2zh/"+source.value+"/"+target.value,{method:"POST",headers:{"Content-Type":"application/pdf"},body:current});
      if(response.status===503)throw Error("ติดตั้ง pdf2zh ให้เรียกได้จาก PATH แล้วเปิด Trela ใหม่");
      if(!response.ok||!response.headers.get("content-type")?.startsWith("application/pdf"))throw Error("แปล PDF ไม่สำเร็จ ตรวจสอบ pdf2zh และการเชื่อมต่อ Google");
      const blob=await response.blob();
      if(token!==generation)return;
      saveBlob(blob,name.replace(/\.pdf$/i,"")+"-"+target.value+".pdf");
      status.textContent="ดาวน์โหลด PDF ฉบับแปลแล้ว";
    }catch(e){if(token===generation)status.textContent=e.message;}
    finally{chooser.disabled=use.disabled=false;updateControls();}
  });
  layout.hidden=location.origin!=="http://127.0.0.1:48731";
  function updateControls(){
    source.disabled=target.disabled=!!job||chooser.disabled;
    layout.disabled=translate.disabled=!pages.length||source.disabled||source.value===target.value;
  }
  const translate=action("แปลทุกหน้าในเครื่อง",runTranslation),stop=action("หยุดแปล",()=>job?.abort());
  const save=action("บันทึกหน้านี้เป็นโน้ต",()=>{
    const p=pages[index],text=report(p,index);if(text.length>60000){status.textContent="หน้านี้ยาวเกินขนาดโน้ต ใช้ดาวน์โหลดผลการอ่าน";return;}
    $("dialog").close();addObject("note",(name.slice(0,125)+" · หน้า "+(index+1)),text);
  });
  const download=action("ดาวน์โหลดผลการอ่าน",()=>saveBlob(new Blob([pages.map(report).join("\n\n———\n\n")],{type:"text/plain;charset=utf-8"}),name+".reading.txt"));
  function report(p,i){
    const t=p.translations.get(source.value+":"+target.value);
    return [name+" · หน้า "+(i+1),"สรุปจากต้นฉบับ",p.summary||"ไม่พบข้อความ",t?"สรุปฉบับแปล\n"+t.summary+"\n\nคำแปล ("+target.value+")\n"+t.full:"", "ต้นฉบับ",p.text].filter(Boolean).join("\n\n");
  }
  function show(){
    const p=pages[index],key=source.value+":"+target.value;
    back.disabled=!p||index===0;forward.disabled=!p||index>=pages.length-1;
    position.textContent=p?"หน้า "+(index+1)+" / "+pages.length:"";
    save.disabled=!p?.text;download.disabled=!p;updateControls();
    stop.hidden=!job;pane.replaceChildren();
    edit.disabled=!p;edit.textContent=editing?"กลับไปดูสรุป":"แก้ไของค์ประกอบในหน้านี้";
    if(!p)return;
    if(editing){
      const token=generation,page=index;pane.append(el("p","empty","กำลังตรวจจับข้อความและรูปภาพ…"));
      pdfPageEditor(current,page+1,name).then(node=>{if(token===generation&&editing&&page===index)pane.replaceChildren(node);})
        .catch(e=>{if(token===generation&&editing&&page===index)pane.replaceChildren(el("p","empty",e.message));});
      return;
    }
    if(!p.text){pane.append(el("p","empty","หน้านี้ไม่มีชั้นข้อความที่อ่านได้ อาจเป็นภาพสแกนที่ต้องผ่าน OCR"));return;}
    const translation=p.translations.get(key);
    pane.append(el("h3","",translation?"ใจความสำคัญ · "+target.selectedOptions[0].textContent:"ใจความสำคัญ"),el("p","pdf-summary",translation?.summary||p.summary));
    if(translation)pane.append(el("h3","","คำแปล · "+target.selectedOptions[0].textContent),el("p","pdf-text",translation.full));
    const original=el("p","pdf-text");p.sentences.forEach((s,i)=>{original.append(p.important.has(i)?el("mark","",s):document.createTextNode(s)," ");});
    pane.append(el("h3","","ข้อความต้นฉบับ"),original);
  }
  async function open(file,fileName){
    const token=++generation;job?.abort();const prev=loading;loading=null;pdf=null;
    pages=[];index=0;name=fileName;current=file;editing=false;show();status.textContent="กำลังอ่าน PDF…";
    try{
      if(prev)await prev.destroy();
      if(!file||file.size>32*1024*1024)throw Error("เลือก PDF ขนาดไม่เกิน 32 MiB");
      const lib=await loadPdfRuntime(),data=await file.arrayBuffer();if(token!==generation)return;
      const task=lib.getDocument({data,isEvalSupported:false,useSystemFonts:true,disableFontFace:true});loading=task;
      pdf=await task.promise;if(token!==generation)return;
      if(pdf.numPages>400)throw Error("รองรับครั้งละ 400 หน้า กรุณาแบ่งไฟล์ก่อน");
      const result=[];let characters=0;
      for(let i=1;i<=pdf.numPages;i++){
        const page=await pdf.getPage(i),content=await page.getTextContent();if(token!==generation)return;
        const text=content.items.filter(it=>typeof it.str==="string").map(it=>it.str+(it.hasEOL?"\n":" ")).join("").trim();
        characters+=text.length;if(characters>2000000||text.length>120000)throw Error("ข้อความมากเกินไป กรุณาแบ่งไฟล์");
        result.push({text,...pagePassages(text.replace(/\s+/g," ")),translations:new Map()});page.cleanup();
        status.textContent="อ่านหน้า "+i+" / "+pdf.numPages;
      }
      pages=result;status.textContent=name+" · เลือกภาษาต้นฉบับและภาษาปลายทาง แล้วกดแปลทุกหน้า";show();
    }catch(e){if(token===generation)status.textContent=e.name==="PasswordException"?"PDF นี้ต้องใช้รหัสผ่าน กรุณาเปิดและบันทึกสำเนาที่อ่านได้ก่อน":e.message;}
    finally{if(token===generation&&loading){const task=loading;loading=null;pdf=null;await task.destroy();}}
  }
  async function runTranslation(){
    if(job||!pages.length)return;
    const ctrl=new AbortController(),key=source.value+":"+target.value,token=generation;
    job=ctrl;show();let translator;
    try{
      if(!globalThis.Translator)throw Error("เบราว์เซอร์นี้ยังไม่มี Translator API กรุณาเปิดใน Chrome เดสก์ท็อปที่รองรับ");
      const pair={sourceLanguage:source.value,targetLanguage:target.value};
      if(await Translator.availability(pair)==="unavailable")throw Error("เครื่องนี้ยังไม่รองรับคู่ภาษาที่เลือก");
      status.textContent="กำลังเตรียมโมเดลภาษา · ครั้งแรกอาจต้องดาวน์โหลด";
      translator=await Translator.create({...pair,signal:ctrl.signal,monitor(m){
        m.addEventListener("downloadprogress",e=>{if(token===generation)status.textContent="ดาวน์โหลดโมเดลภาษา "+Math.round(e.loaded*100)+"%";});
      }});
      for(const [i,p] of pages.entries()){
        ctrl.signal.throwIfAborted();if(!p.text||p.translations.has(key))continue;
        status.textContent="กำลังแปลหน้า "+(i+1)+" / "+pages.length;
        const parts=[];let chunk="";
        async function flush(){if(chunk){parts.push(await translator.translate(chunk,{signal:ctrl.signal}));chunk="";}}
        for(const sentence of p.sentences){
          if(chunk.length+sentence.length>1800)await flush();
          for(const c of sentence){if(chunk.length>=1800)await flush();chunk+=c;}chunk+=" ";
        }
        await flush();ctrl.signal.throwIfAborted();const full=parts.join("\n");p.translations.set(key,{full,summary:pagePassages(full).summary});if(i===index)show();
      }
      status.textContent="แปลหน้าที่มีข้อความครบแล้ว";
    }catch(e){if(token===generation)status.textContent=ctrl.signal.aborted?"หยุดแล้ว · กดแปลอีกครั้งเพื่อทำหน้าที่เหลือต่อ":e.message;}
    finally{translator?.destroy();if(job===ctrl){job=null;show();}}
  }
  chooser.onchange=()=>{const f=chooser.files[0];if(f)open(f,f.name);};
  source.onchange=target.onchange=show;
  nav.append(back,position,forward);controls.append(label("ภาษาต้นฉบับ",source),label("แปลเป็น",target),translate,stop,layout);
  const picked=selected(),use=action("อ่าน PDF จากการ์ดที่เปิดอยู่",guarded(async()=>{await tail;const f=await read("assets",picked.asset);await open(f,picked.title);}));
  nav.append(edit);
  dialog("PDF reader",label("เปิด PDF จากเครื่อง",chooser),...(picked?.kind==="file"?[use]:[]),controls,status,nav,pane,foot(download,save));show();
  $("dialog").addEventListener("close",()=>{generation++;job?.abort();loading?.destroy();},{once:true});
}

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
function pdfReader(){
  const chooser=el("input");chooser.type="file";chooser.accept=".pdf,application/pdf";
  const langs=[["en","English"],["th","ไทย"],["ja","日本語"],["zh","中文"],["fr","Français"],["de","Deutsch"],["es","Español"]];
  const source=pickOptions(langs),target=pickOptions(langs);target.value="th";
  const status=el("p"),nav=el("div","pdf-controls"),pane=el("section","pdf-content"),controls=el("div","pdf-controls");
  status.setAttribute("role","status");const position=el("output");
  let pages=[],index=0,name="",loading=null,generation=0,job=null,pdf=null;
  const back=action("‹ ก่อนหน้า",()=>{index--;show();}),forward=action("ถัดไป ›",()=>{index++;show();});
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
    save.disabled=!p?.text;download.disabled=!p;translate.disabled=!p||!!job||source.value===target.value;
    source.disabled=target.disabled=!!job;stop.hidden=!job;pane.replaceChildren();
    if(!p)return;
    if(!p.text){pane.append(el("p","empty","หน้านี้ไม่มีชั้นข้อความที่อ่านได้ อาจเป็นภาพสแกนที่ต้องผ่าน OCR"));return;}
    const translation=p.translations.get(key);
    pane.append(el("h3","",translation?"ใจความสำคัญ · "+target.selectedOptions[0].textContent:"ใจความสำคัญ"),el("p","pdf-summary",translation?.summary||p.summary));
    if(translation)pane.append(el("h3","","คำแปล · "+target.selectedOptions[0].textContent),el("p","pdf-text",translation.full));
    const original=el("p","pdf-text");p.sentences.forEach((s,i)=>{original.append(p.important.has(i)?el("mark","",s):document.createTextNode(s)," ");});
    pane.append(el("h3","","ข้อความต้นฉบับ"),original);
  }
  async function open(file,fileName){
    const token=++generation;job?.abort();const prev=loading;loading=null;pdf=null;
    pages=[];index=0;name=fileName;show();status.textContent="กำลังอ่าน PDF…";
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
  nav.append(back,position,forward);controls.append(label("ภาษาต้นฉบับ",source),label("แปลเป็น",target),translate,stop);
  const picked=selected(),use=action("อ่าน PDF จากการ์ดที่เปิดอยู่",guarded(async()=>{await tail;const f=await read("assets",picked.asset);await open(f,picked.title);}));
  dialog("PDF reader",label("เปิด PDF จากเครื่อง",chooser),...(picked?.kind==="file"?[use]:[]),controls,status,nav,pane,save,download);show();
  $("dialog").addEventListener("close",()=>{generation++;job?.abort();loading?.destroy();},{once:true});
}

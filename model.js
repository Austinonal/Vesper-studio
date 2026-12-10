"use strict";
const Vesper = (() => {
  const id = () => crypto.randomUUID();
  const MAX_FILE = 6 * 1024 * 1024;
  const MAX_TOTAL = 18 * 1024 * 1024;
  const MAX_INK = 1000, MAX_INK_POINTS = 2000;
  function object(kind, title, body, x, y, asset = null) {
    return {id:id(), kind, title, body, x, y, asset};
  }
  function workspace(name) {
    return {id:id(), name, objects:[], view:{x:24,y:30,z:1,tab:"canvas",selected:null,dock:false,winX:70,winY:70,width:330,height:356}};
  }
  function seed() {
    const p = workspace("Optics lab");
    p.objects.push(object("study","Aperture assembly","An exploded optical study. Follow the light path through the lens stack.",0,0),
      object("note","Material direction","Explore smoked glass, brushed titanium and a warm copper finish. Keep the optical path visible.",390,12),
      object("note","Next experiment","Compare the spacing between lens elements. Record the change in silhouette.",390,224));
    return {rev:0,active:p.id,projects:[p],theme:"hud"};
  }
  function assert(ok,msg) { if(!ok) throw Error(msg); }
  const str = (s, max) => typeof s === "string" && s.length <= max;
  const coord = n => Number.isFinite(n) && Math.abs(n) <= 1e9;
  const color = c => /^#[0-9a-f]{6}$/i.test(c), pct = n => Number.isFinite(n) && n >= 0 && n <= 100;
  const jpeg = s => typeof s === "string" && s.length <= 300000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
  // A book: cover, title and text colours, a font and spine height, then pages of placed text and photo blocks.
  function book(k) {
    const blocks = Array.isArray(k?.pages) ? k.pages.flatMap(p => Array.isArray(p?.blocks) ? p.blocks : [null]) : [];
    return !!k && typeof k === "object" && Array.isArray(k.pages) && k.pages.every(p => p && Array.isArray(p.blocks)) && color(k.cover) && color(k.ink) && color(k.text) && ["sans","serif","mono","display","narrow","hand"].includes(k.font) && ["s","m","l"].includes(k.size)
      && k.pages.length >= 1 && k.pages.length <= 200 && k.pages.every(p => p.blocks.length <= 40) && blocks.filter(b => b?.type === "image").length <= 60
      && blocks.every(b => b && str(b.id,100) && pct(b.x) && pct(b.y) && pct(b.w) && (b.type === "body" || b.type === "text" && str(b.text,20000) || b.type === "image" && jpeg(b.src)));
  }
  function validate(b) {
    assert(b && b.version===1 && b.project && Array.isArray(b.files),"Unsupported backup format.");
    const p=b.project;
    assert(str(p.name,80) && p.name.trim() && Array.isArray(p.objects) && p.objects.length<=500,"Invalid workspace.");
    assert(b.files.length<=500,"Too many files.");
    const files=new Map(); let bytes=0;
    for (const f of b.files) {
      assert(f && str(f.id,80) && !files.has(f.id) && str(f.type,160) && str(f.data,Math.ceil(MAX_FILE/3)*4) && f.data.length%4===0 && /^[A-Za-z0-9+/]*={0,2}$/.test(f.data),"Invalid asset.");
      bytes+=f.data.length; files.set(f.id,f);
    }
    assert(bytes<=MAX_TOTAL*4/3+1000,"Backup exceeds asset limit.");
    const ids=new Set();
    for(const o of p.objects) {
      assert(o && str(o.id,80) && o.id && !ids.has(o.id) && ["note","study","file"].includes(o.kind) && str(o.title,160) && str(o.body,60000) && coord(o.x) && coord(o.y),"Invalid object.");
      assert(o.kind!=="file" || files.has(o.asset),"Missing asset."); ids.add(o.id);
    }
    const notes=new Set(p.objects.filter(o=>o.kind==="note").map(o=>o.id));
    for(const o of p.objects){
      assert(!o.color||/^#[a-f0-9]{6}$/i.test(o.color),"Invalid color.");
      assert(!o.asset||files.has(o.asset),"Missing image.");
      assert(o.book===undefined||book(o.book),"Invalid book.");
      assert(!o.links||(Array.isArray(o.links)&&o.links.length<=500&&o.links.every(l=>l&&notes.has(l.to)&&l.to!==o.id&&["end","start","both","none"].includes(l.head))),"Invalid arrow.");
    }
    if(p.events!==undefined){
      assert(Array.isArray(p.events)&&p.events.length<=2000,"Invalid calendar.");
      const keys=new Set();
      for(const t of p.events){
        assert(t&&str(t.id,100)&&!keys.has(t.id)&&str(t.title,160)&&/^\d{4}-\d{2}-\d{2}$/.test(t.date)&&Number.isInteger(t.dur)&&t.dur>0&&t.dur<=2880&&(t.start===null||Number.isInteger(t.start)&&t.start>=0&&t.start<1440)&&[1,2,3].includes(t.prio)&&(t.photo===undefined||typeof t.photo==="string"&&t.photo.length<=300000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(t.photo)),"Invalid event.");keys.add(t.id);
      }
    }
    assert(p.ink===undefined||Array.isArray(p.ink)&&p.ink.length<=MAX_INK&&p.ink.every(s=>s&&typeof s.pen==="boolean"&&Array.isArray(s.points)&&s.points.length>=1&&s.points.length<=MAX_INK_POINTS
      &&s.points.every(q=>Array.isArray(q)&&q.length===3&&coord(q[0])&&coord(q[1])&&Number.isFinite(q[2])&&q[2]>=0&&q[2]<=1)),"Invalid ink.");
    const v=p.view;
    assert(v && coord(v.x) && coord(v.y) && Number.isFinite(v.z) && v.z>=.2 && v.z<=3 && ["canvas","library","calendar"].includes(v.tab),"Invalid view.");
    return b;
  }
  function digest(objects) {
    const sentences=objects.flatMap(o=>o.body.split(/(?<=[.!?。])\s+|\n+/u).filter(s=>s.trim()).map(s=>({s:s.trim(),title:o.title})));
    const words=s=>s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
    const freq=new Map();
    for(const {s} of sentences) for(const w of new Set(words(s))) freq.set(w,(freq.get(w)||0)+1);
    const score=s=>{const w=words(s);return w.reduce((a,k)=>a+(freq.get(k)||0),0)/Math.max(1,w.length);};
    return sentences.sort((a,b)=>score(b.s)-score(a.s)).slice(0,4).map(a=>a.title+" — "+a.s).join("\n\n") || "Add a note with text to generate a digest.";
  }
  return {id,object,workspace,seed,validate,digest,MAX_FILE,MAX_TOTAL,MAX_INK,MAX_INK_POINTS};
})();
if(typeof module!=="undefined") module.exports=Vesper;

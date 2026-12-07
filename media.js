"use strict";

function mediaLab() {
  const source = el("input");
  source.type = "file";
  source.accept = "image/png,image/jpeg,image/webp";
  const width = el("input");
  width.type = "number";
  width.min = 1;
  width.max = 4096;
  width.value = 1200;
  const quality = el("input");
  quality.type = "range";
  quality.min = 1;
  quality.max = 100;
  quality.value = 85;
  function options(items) {
    const select = el("select");
    for (const [name,value] of items) select.add(new Option(name,value));
    return select;
  }
  const crop = options([["Original","0"],["Square","1"],["Portrait 4:5","0.8"],["Landscape 16:9",String(16/9)]]);
  const rotate = options([["Original","0"],["90°","90"],["180°","180"],["270°","270"]]);
  const flip = options([["Original","1"],["Mirror horizontally","-1"]]);
  const filter = options([["Original","none"],["Monochrome","grayscale(1)"],["Sepia","sepia(1)"],["Negative","invert(1)"]]);
  const format = options([["WebP","image/webp"],["JPEG","image/jpeg"],["PNG","image/png"]]);
  const canvas = el("canvas");
  canvas.style.cssText = "display:block;width:auto;height:auto;max-width:100%;max-height:175px;margin:12px auto";
  const info = el("p","","Choose an image from this device.");
  info.setAttribute("role","status");
  let bitmap, name, request = 0, dimensions;
  function draw(full = false) {
    if (!bitmap) return;
    const angle = Number(rotate.value);
    const sideways = angle % 180 !== 0;
    const ratio = Number(crop.value) || bitmap.width / bitmap.height;
    const sw = Math.min(bitmap.width, bitmap.height * ratio), sh = sw / ratio;
    const w = Number(width.value), h = Math.max(1,Math.round(w * (sideways ? ratio : 1/ratio)));
    const valid = Number.isInteger(w) && w >= 1 && w <= 4096 && h <= 4096;
    save.disabled = download.disabled = !valid;
    canvas.hidden = !valid;
    if (!valid) { info.textContent = "Choose a width that keeps both sides within 4096 px."; return; }
    dimensions = [w,h];
    const scale = full ? 1 : Math.min(1,560/Math.max(w,h));
    const out = full ? el("canvas") : canvas;
    out.width = Math.max(1,Math.round(w*scale));
    out.height = Math.max(1,Math.round(h*scale));
    const ctx = out.getContext("2d");
    if (format.value === "image/jpeg") {ctx.fillStyle = "#fff";ctx.fillRect(0,0,out.width,out.height);}
    ctx.translate(out.width/2,out.height/2);
    ctx.scale(Number(flip.value),1);
    ctx.rotate(angle*Math.PI/180);
    ctx.filter = filter.value;
    const dw = sideways ? out.height : out.width, dh = sideways ? out.width : out.height;
    ctx.drawImage(bitmap,(bitmap.width-sw)/2,(bitmap.height-sh)/2,sw,sh,-dw/2,-dh/2,dw,dh);
    quality.disabled = format.value === "image/png";
    info.textContent = bitmap.width+" × "+bitmap.height+" → "+w+" × "+h+" px";
    return out;
  }
  async function output(toBoard) {
    const out = draw(true);
    if (!out) return;
    const pid = state.active, stem = name.replace(/\.[^.]+$/,"").slice(0,130);
    const blob = await new Promise(resolve=>out.toBlob(resolve,format.value,Number(quality.value)/100));
    if (!blob) throw Error("Image encoding failed.");
    const filename = stem+"-edit."+blob.type.split("/")[1];
    if (!toBoard) { saveBlob(blob,filename); return; }
    await tail;
    const assets = await Promise.all(project().objects.filter(o=>o.asset).map(o=>read("assets",o.asset)));
    if (blob.size>M.MAX_FILE || assets.reduce((total,b)=>total+(b?.size||0),blob.size)>M.MAX_TOTAL) throw Error("Image exceeds the workspace limits. Reduce width or download the file.");
    if (pid!==state.active) throw Error("Workspace changed. Reopen Image lab.");
    const id = M.id();
    $("dialog").close();
    addObject("file",filename,"Image lab · "+out.width+" × "+out.height,id,[[id,blob]]);
  }
  const download = action("Download image",guarded(()=>output(false)));
  const save = action("Add image to board",guarded(()=>output(true)));
  save.disabled = download.disabled = true;
  canvas.hidden = true;
  const grid = el("div");
  grid.style.cssText = "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 12px";
  for (const [title,input] of [["Output width (px)",width],["Center crop",crop],["Rotate",rotate],["Flip",flip],["Filter",filter],["Format",format],["Quality",quality]]) {
    input.style.width = "100%";
    grid.append(label(title,input)); input.oninput = ()=>draw();
  }
  async function load(blob,title) {
    const ticket = ++request;
    bitmap?.close();bitmap = null;
    save.disabled = download.disabled = canvas.hidden = true;
    if (!blob || !["image/png","image/webp","image/jpeg"].includes(blob.type) || blob.size>12*1024*1024) throw Error("Choose a PNG, JPEG or WebP up to 12 MiB.");
    const decoded = await createImageBitmap(blob);
    if(ticket!==request || !source.isConnected){decoded.close();return;}
    bitmap = decoded; name = title;
    width.value = Math.max(1,Math.floor(bitmap.width*Math.min(1,4096/Math.max(bitmap.width,bitmap.height))));
    draw();
  }
  source.onchange = guarded(()=>source.files[0] && load(source.files[0],source.files[0].name));
  const current = selected();
  dialog("Image lab",label("Source image",source),canvas,info,grid,save,download);
  if(current?.kind==="file") guarded(async()=>{
    const blob = await read("assets",current.asset);
    if (!request && blob?.type.match(/^image\/(png|jpeg|webp)$/)) await load(blob,current.title);
  })();
}

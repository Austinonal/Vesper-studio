"use strict";
// Pen mode: freehand ink over the board. Strokes live in project().ink, so undo, saving and backups cover them.
// shortcut: ink is anchored to the board, not to cards, so moving a card leaves its circle behind; anchor strokes to a card id when that is wanted.
let pen=false,stroke=null;
const svgNode=(tag,attrs)=>{const n=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
function inkPath(points,real){
  // A real pen sends pressure; a mouse or finger gets perfect-freehand's speed-based pressure instead.
  const outline=getStroke(points,{size:5,thinning:.6,smoothing:.5,streamline:.45,simulatePressure:!real});
  return outline.length?"M"+outline.map(([x,y])=>x.toFixed(1)+" "+y.toFixed(1)).join("L")+"Z":"";
}
function drawInk(){
  const strokes=project().ink||[];
  $("ink").replaceChildren(...strokes.map(s=>svgNode("path",{d:inkPath(s.points,s.pen)})));
  $("ink").setAttribute("aria-label",strokes.length?"Freehand ink · "+strokes.length+" strokes":"No ink");
  $("clearInk").disabled=!strokes.length;
}
function setPen(on){
  pen=on;$("board").classList.toggle("inking",on);$("pen").setAttribute("aria-pressed",String(on));$("clearInk").hidden=!on;
  message(on?"Pen on · draw on the board · P or Esc to stop":"Pen off");
}
function inkPoint(e){
  const r=$("board").getBoundingClientRect(),v=project().view;
  return [+((e.clientX-r.left-v.x)/v.z).toFixed(1),+((e.clientY-r.top-v.y)/v.z).toFixed(1),+(e.pressure||.5).toFixed(2)];
}
// Called first by the board's pointerdown; returns true when the pen takes the gesture.
function penDown(e){
  if(!pen)return false;
  if((project().ink||[]).length>=M.MAX_INK){message("Ink limit is "+M.MAX_INK+" strokes · clear some first");return true;}
  const path=svgNode("path",{});$("ink").append(path);
  stroke={id:e.pointerId,real:e.pointerType==="pen",points:[inkPoint(e)],path};
  $("board").setPointerCapture(e.pointerId);path.setAttribute("d",inkPath(stroke.points,stroke.real));return true;
}
// Track phase: the line follows the pointer 1:1, written straight to the path with no re-render.
$("board").addEventListener("pointermove",e=>{
  if(!stroke||stroke.id!==e.pointerId)return;
  for(const c of e.getCoalescedEvents?.()||[e])if(stroke.points.length<M.MAX_INK_POINTS)stroke.points.push(inkPoint(c));
  stroke.path.setAttribute("d",inkPath(stroke.points,stroke.real));
});
$("board").addEventListener("pointerup",e=>{
  if(!stroke||stroke.id!==e.pointerId)return;const s=stroke;stroke=null;
  edit(()=>{(project().ink??=[]).push({points:s.points,pen:s.real});});
});
$("board").addEventListener("pointercancel",()=>{stroke?.path.remove();stroke=null;});
$("pen").onclick=()=>setPen(!pen);
$("clearInk").onclick=()=>{edit(()=>{project().ink=[];});message("Ink cleared · Ctrl+Z brings it back");};
document.addEventListener("keydown",e=>{
  if(!state||e.ctrlKey||e.metaKey||e.altKey||e.target.matches("input,textarea,select")||$("dialog").matches(":modal")||project().view.tab!=="canvas")return;
  if(e.key.toLowerCase()==="p")setPen(!pen);else if(e.key==="Escape"&&pen)setPen(false);
});

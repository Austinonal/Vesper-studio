"use strict";
const localDay=()=>E.dkey(new Date());
let visibleMonth=localDay().slice(0,7),calendarDay=null;  // calendarDay: the day page is open (dayview.js)
function contextFor(date){
  const clock=new Date();
  return {tasks:project().events||[],today:date,now:date===localDay()?clock.getHours()*60+clock.getMinutes():540,set:{dayStart:540,dayEnd:1080,buf:5}};
}
function inputOf(type,value){const i=el("input");i.type=type;i.value=value;return i;}
function eventTime(t){return t.start==null?"Unscheduled":E.hm(t.start);}
function calendarCommit(tasks){project().events=tasks;persist();render();}
function editEvent(date,existing){
  const t=existing||{title:"",date,start:540,dur:30,prio:2,energy:"lo",fixed:true,deadline:null,done:false};
  const title=field(t.title,160),day=inputOf("date",t.date),time=inputOf("time",E.hm(t.start??540)),duration=inputOf("number",t.dur),deadline=inputOf("time",t.deadline==null?"":E.hm(t.deadline));
  const fixed=pickOptions([["fixed","Fixed appointment"],["flex","Flexible task"]]),priority=pickOptions([["3","Must do"],["2","Should do"],["1","Could do"]]),energy=pickOptions([["hi","High focus"],["lo","Light work"]]),done=inputOf("checkbox","");
  fixed.value=t.fixed?"fixed":"flex";priority.value=t.prio;energy.value=t.energy;done.checked=t.done;
  const save=action("Save event",guarded(()=>{
    const dur=Number(duration.value);if(!day.value||!title.value.trim()||!time.value||!Number.isInteger(dur)||dur<1||dur>1440)throw Error("Enter a date, title, start time and duration of 1–1440 minutes.");
    if(!existing&&(project().events||[]).length>=2000)throw Error("Calendar limit is 2000 events.");
    const n={id:existing?.id||M.id(),title:title.value.trim(),date:day.value,start:E.toMin(time.value),dur,prio:Number(priority.value),fixed:fixed.value==="fixed",energy:energy.value,deadline:deadline.value?E.toMin(deadline.value):null,done:done.checked,brk:false,ord:existing?.ord||Date.now(),...(existing?.photo&&{photo:existing.photo})};
    let all=[...(project().events||[]).filter(e=>e.id!==n.id),n];const c=contextFor(localDay());
    for(const d of new Set([t.date,n.date]))all=E.replanDay(all,d,c).tasks;
    visibleMonth=n.date.slice(0,7);$("dialog").close();calendarCommit(all);
  }));
  const remove=action("Delete event",()=>{if(confirm("Delete this event?")){$("dialog").close();calendarCommit(E.replanDay(project().events.filter(e=>e.id!==t.id),t.date,contextFor(localDay())).tasks);}});
  dialog(existing?"Edit event":"New event",label("Title",title),label("Date",day),label("Start",time),label("Minutes",duration),label("Schedule",fixed),label("Priority",priority),label("Energy",energy),label("Deadline (optional)",deadline),label("Completed",done),save,...(existing?[remove]:[]));title.focus();
}
function drawCalendar(){
  const root=$("calendar"),nav=el("div","cal-nav"),grid=el("div","cal-grid");
  const first=new Date(visibleMonth+"-01T12:00:00"),monthMove=n=>{visibleMonth=E.dkey(new Date(first.getFullYear(),first.getMonth()+n,1)).slice(0,7);drawCalendar();};
  nav.append(action("‹",()=>monthMove(-1)),el("h2","",first.toLocaleDateString(undefined,{month:"long",year:"numeric"})),action("›",()=>monthMove(1)),action("Today",()=>{visibleMonth=localDay().slice(0,7);drawCalendar();}),action("+ Event",()=>editEvent(visibleMonth===localDay().slice(0,7)?localDay():visibleMonth+"-01")),action("Adapt plan",adaptForm));
  for(const name of ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"])grid.append(el("strong","weekday",name));
  const offset=(first.getDay()+6)%7;
  for(let j=0;j<42;j++){
    const day=E.addDays(visibleMonth+"-01",j-offset),cell=el("div","cal-cell"+(day.slice(0,7)!==visibleMonth?" outside":"")+(day===localDay()?" today":""));
    const button=action(String(Number(day.slice(-2))),()=>openDay(day));button.setAttribute("aria-label","Open day "+day);cell.append(button);
    for(const t of (project().events||[]).filter(t=>t.date===day).sort((a,b)=>(a.start??1500)-(b.start??1500)))cell.append(action((t.done?"✓ ":"")+eventTime(t)+" "+t.title,()=>openDay(day,t.id)));
    grid.append(cell);
  }root.replaceChildren(nav,grid);
  if(calendarDay)drawDay(calendarDay);
}
$("calendarTab").onclick=()=>{if(!canLeave())return;project().view.selected=null;tab("calendar");};
function adaptForm(){
  const date=inputOf("date",localDay()),clock=inputOf("time",E.hm(contextFor(localDay()).now)),mins=inputOf("number",30),title=field("งานด่วน",160),newStart=inputOf("time","10:00");
  const reason=pickOptions([["late","เริ่มช้ากว่าแผน"],["emergency","เกิดเหตุฉุกเฉิน"],["overrun","งานใช้เวลานานขึ้น"],["urgent","แทรกงานด่วน"],["cancel","ยกเลิกหรือเลื่อนงาน"],["tired","เหนื่อย ต้องพัก"],["move","นัดเปลี่ยนเวลา"],["free","งานจบก่อนกำหนด"],["sync","จัดเวลาที่เหลือใหม่"]]);
  const target=el("select"),rest=inputOf("checkbox",""),carry=inputOf("checkbox",""),cancelTo=pickOptions([["tomorrow","หาวันใหม่"],["drop","ลบออกจากแผน"]]);
  const conditional=[[label("Event",target),["overrun","move","cancel"]],[label("Minutes",mins),["late","emergency","overrun","urgent","tired"]],[label("Urgent task",title),["urgent"]],[label("New appointment time",newStart),["move"]],[label("Unavailable for rest of day",rest),["emergency"]],[label("Carry unfinished previous days",carry),["sync"]],[label("Cancelled task",cancelTo),["cancel"]]];
  function update(){target.replaceChildren();for(const e of (project().events||[]).filter(e=>e.date===date.value&&!e.done)){const o=el("option","",e.title);o.value=e.id;target.append(o);}for(const [l,types] of conditional)l.hidden=!types.includes(reason.value);}
  date.onchange=reason.onchange=update;update();
  dialog("Adapt calendar",label("Day to adapt",date),label("Plan from time",clock),label("What changed?",reason),...conditional.map(a=>a[0]),action("Preview plans",guarded(()=>{
    if(!date.value||!clock.value||date.value<localDay())throw Error("Choose today or a future date.");
    if(["overrun","move","cancel"].includes(reason.value)&&!target.value)throw Error("Choose a scheduled event first.");
    if(!Number.isInteger(+mins.value)||+mins.value<1||+mins.value>1440||!newStart.value||!title.value.trim())throw Error("Check duration, title and time.");
    const c=contextFor(date.value);c.now=E.toMin(clock.value);
    previewAdapt(c,{type:reason.value,min:+mins.value,title:title.value,id:target.value,start:E.toMin(newStart.value),rest:rest.checked,carry:carry.checked,to:cancelTo.value},{});
  })));
}
function previewAdapt(c,ch,tg){
  const r=E.previewTime(c,ch,tg),box=el("div"),modes=pickOptions(r.plans.map(p=>[p.mode,p.mode+(p.mode===r.best?" · recommended":"")+" · deferred "+p.deferMin+" min"]));
  modes.value=r.mode;modes.onchange=()=>previewAdapt(c,ch,{...tg,mode:modes.value});
  const gone=new Map(r.gone.map(g=>[g.id,g.to])),after=new Map(r.after.map(t=>[t.id,{...t}])),dates=new Set();
  for(const t of c.tasks)if(!after.has(t.id)&&gone.get(t.id)!=="drop")after.set(t.id,{...t});
  for(const id of new Set([...Object.keys(r.homes),...r.moved])){const t=after.get(id);if(t){t.date=r.homes[id]||E.addDays(c.today,1);if(!t.fixed)t.start=null;dates.add(t.date);}}
  let next=[...after.values()];for(const d of dates)next=E.replanDay(next,d,c).tasks;
  const describe=t=>t.date+" "+eventTime(t)+" · "+t.dur+"m"+(t.done?" ✓":"");
  for(const t of next){const prev=c.tasks.find(a=>a.id===t.id);if(!prev||describe(prev)!==describe(t))box.append(el("p","",t.title+" · "+(prev?describe(prev):"New")+" → "+describe(t)));}
  for(const [id,to] of gone)if(to==="drop")box.append(el("p","","Remove · "+c.tasks.find(t=>t.id===id)?.title));
  if(!box.children.length)box.append(el("p","","No schedule changes."));
  const tips=r.tips.map(x=>el("p","",x.t));
  const controls=[];if(r.over.length){const b=inputOf("checkbox","");b.checked=tg.over!==false;b.onchange=()=>previewAdapt(c,ch,{...tg,over:b.checked});controls.push(label("Move overflow to an available day",b));}
  if(r.opt.pull){const b=inputOf("checkbox","");b.checked=!!tg.pull;b.onchange=()=>previewAdapt(c,ch,{...tg,pull:b.checked?r.opt.pull.id:null});controls.push(label("Pull from tomorrow · "+r.opt.pull.title,b));}
  dialog("Review adapted plan",label("Strategy",modes),...controls,box,...tips,action("Apply this plan",guarded(()=>{if(next.length>2000)throw Error("Calendar limit is 2000 events.");visibleMonth=c.today.slice(0,7);$("dialog").close();calendarCommit(next);})),action("Back",adaptForm));
}

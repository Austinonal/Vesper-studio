const {test}=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const E=vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../schedule.js"),"utf8")+"; E");
test("all nine schedule disruptions produce a preview without changing the original day",()=>{
 const today="2090-04-10",task={id:"a",title:"Draft",date:today,start:540,dur:60,prio:2,energy:"hi",done:false,fixed:false,deadline:650,ord:1};
 const c={today,now:555,set:{dayStart:540,dayEnd:1080,buf:5},tasks:[task,{...task,id:"b",date:"2090-04-09"}]};
 const original=JSON.stringify(c);
 for(const type of ["late","emergency","overrun","urgent","cancel","tired","move","free","sync"]){
   const r=E.previewTime(c,{type,id:"a",min:30,start:750,title:"Urgent",to:"tomorrow",carry:true},{});
   assert.ok(r.plans.length);assert.ok(r.tips.length);assert.equal(JSON.stringify(c),original);
   if(type==="cancel")assert.equal(r.homes.a,"2090-04-11");
   if(type==="move")assert.equal(r.after[0].start,750);
   if(type==="sync")assert.ok(r.after.some(t=>t.id==="b"));
 }
});

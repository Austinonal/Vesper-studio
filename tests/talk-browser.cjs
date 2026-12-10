// Small talk: typed replies show under the prompt and read real data; spoken words that match nothing get a hint.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER,args:["--use-fake-ui-for-media-stream"]});
  try{
    const context=await browser.newContext({permissions:["microphone"]}),p=await context.newPage(),errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await p.addInitScript(()=>{window.__said=[];speechSynthesis.speak=u=>window.__said.push(u.text);
      window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){setTimeout(()=>{this.onresult({results:[[{transcript:"ฟันเฟืองสีม่วง"}]]});this.onend();},50);}stop(){}};});
    await p.route("http://localhost/**",route=>new URL(route.request().url()).pathname==="/api/voice"?route.fulfill({json:{voicestudio:false}}):route.fulfill({path:process.argv[2],contentType:"text/html"}));
    await p.route(/^https:/,route=>route.abort());
    await p.goto("http://localhost/");await p.locator("#homePage").waitFor();
    const say=async text=>{await p.fill("#homePrompt",text);await p.press("#homePrompt","Enter");await p.waitForTimeout(150);return p.locator("#voiceStatus").textContent();};
    await p.evaluate(()=>{const d=localDay();project().events=[{id:"t1",title:"ประชุมทีม",date:d,start:Math.min(1439,new Date().getHours()*60+new Date().getMinutes()+1),dur:1,prio:2,fixed:true,energy:"lo",deadline:null,done:false,brk:false,ord:1}];});
    assert.match(await say("สวัสดีครับ"),/(สวัสดี|ดึกแล้วนะ).*วันนี้มี 1 รายการ (ถัดไปคือ ประชุมทีม|ผ่านไปหมดแล้ว)/);
    assert.match(await say("วันนี้มีอะไรบ้าง"),/\d\d:\d\d ประชุมทีม/);
    assert.match(await say("กี่โมงแล้ว"),/ตอนนี้ \d\d:\d\d น\./);
    assert.match(await say("วันนี้อารมณ์ดีมาก"),/ดีมาก แล้วครับ/);
    assert.equal(await p.evaluate(()=>moodOf(moodData(),dayKey(new Date()))),5);
    await say("วันนี้อารมณ์ดีมาก");
    assert.equal(await p.evaluate(()=>moodOf(moodData(),dayKey(new Date()))),5,"saying it twice keeps the mood");
    assert.equal(await p.evaluate(()=>$("dialog").open),false,"small talk opens no dialog");
    assert.match(await say("พรุ่งนี้มีอะไร"),/พรุ่งนี้ยังว่าง/);
    await p.evaluate(()=>{const d=new Date();d.setDate(d.getDate()+1);project().events.push({id:"t2",title:"ทำฟัน",date:E.dkey(d),start:600,dur:30,prio:2,fixed:true,energy:"lo",deadline:null,done:false,brk:false,ord:2});});
    assert.match(await say("พรุ่งนี้มีอะไรบ้าง"),/พรุ่งนี้มี 1 รายการครับ 10:00 ทำฟัน/);
    assert.match(await say("เบื่อจัง"),/เปิดเพลง lofi/);
    assert.match(await say("สุ่มเลข 5 ถึง 5"),/ได้เลข 5 ครับ/);
    assert.match(await say("หัวหรือก้อย"),/ออก(หัว|ก้อย)ครับ/);
    assert.match(await say("เล่ามุกหน่อย"),/ครับ$/);
    // Voice: unknown words get the hint, nothing opens.
    await p.click("#homeMic");await p.waitForFunction(()=>window.__said.length>0);
    assert.match(await p.evaluate(()=>window.__said[0]),/^ยังไม่เข้าใจครับ/);
    assert.equal(await p.evaluate(()=>$("dialog").open),false);
    assert.deepEqual(errors,[]);
    console.log("PASS talk: greet with plan, today list, time, mood logged once, tomorrow, bored, pick, coin, joke, spoken unknown gets a hint");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

// Voice command end to end with a fake microphone: VoiceStudio path (record -> transcribe -> run -> speak)
// and the Web Speech fallback (webkitSpeechRecognition + speechSynthesis), both served over http as by the launcher.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const added=[];
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.TRELA_BROWSER,args:["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--autoplay-policy=no-user-gesture-required"]});
  try{
    async function page(studio,heard){
      added.length=0;const context=await browser.newContext({permissions:["microphone"]}),p=await context.newPage(),spoken=[],errors=[];
      p.on("pageerror",e=>errors.push(e.message));
      await p.addInitScript(said=>{
        window.__said=[];speechSynthesis.speak=u=>window.__said.push([u.text,u.lang]);
        window.MediaRecorder=class extends MediaRecorder {
          start(...args){super.start(...args);window.__recording=true;}
        };
        window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){setTimeout(()=>{this.onresult({results:[[{transcript:said}]]});this.onend();},50);}stop(){}};
      },heard);
      await p.route("http://localhost/**",async route=>{
        const r=route.request(),url=new URL(r.url());
        if(url.pathname==="/api/voice")return route.fulfill({json:{voicestudio:studio}});
        if(url.pathname==="/api/voice/transcribe"){assert.match(r.headers()["content-type"],/^audio\//);assert.ok(r.postDataBuffer().length>0);return route.fulfill({json:{text:heard}});}
        if(url.pathname==="/api/voice/voices")return route.fulfill({json:{voices:[{id:"p1",name:"Hanni (Korea)",language:"ko"},{id:"p2",name:"Kim minji",language:"ko"},...added],
          tts:{active:"omnivoice",engines:[{id:"omnivoice",name:"OmniVoice",available:true,reason:"",device:"cuda"},{id:"voxcpm2",name:"VoxCPM2",available:false,reason:"Not installed",device:""}]},asr:null}});
        if(url.pathname==="/api/voice/speech"){const {text,voice}=r.postDataJSON();spoken.push([text,voice]);return route.fulfill({status:502});}
        return route.fulfill({path:process.argv[2],contentType:"text/html"});
      });
      await p.route(/^https:/,route=>route.abort());
      await p.goto("http://localhost/");return {p,spoken,errors};
    }
    // VoiceStudio: press to record, press again to stop; speech falls back to speechSynthesis when VoiceStudio TTS fails.
    let {p,spoken,errors}=await page(true,"จัดตาราง อ่านหนังสือ 45 นาที");
    // Two taps before discovery finishes must cancel, never start two listeners.
    assert.deepEqual(await p.evaluate(async()=>{
      const check=voiceStudio,mic=$("homeMic");
      let checks=0;
      window.voiceStudio=async()=>{checks++;return false;};
      try{
        await Promise.all([voiceCommand(mic),voiceCommand(mic)]);
        return [checks,mic.getAttribute("aria-pressed")];
      }finally{window.voiceStudio=check;}
    }),[1,"false"]);
    assert.deepEqual(await p.evaluate(async()=>{
      const mic=$("homeMic"),devices=navigator.mediaDevices,get=devices.getUserMedia,check=voiceStudio;
      let allow,ready,stopped=0;
      const requested=new Promise(done=>ready=done);
      window.voiceStudio=async()=>true;
      devices.getUserMedia=()=>new Promise(resolve=>{allow=resolve;ready();});
      try{
        const pending=voiceCommand(mic);
        await requested;
        await voiceCommand(mic);
        allow({getTracks:()=>[{stop:()=>stopped++}]});
        await pending;
        return [stopped,mic.getAttribute("aria-pressed")];
      }finally{devices.getUserMedia=get;window.voiceStudio=check;}
    }),[1,"false"]);
    await p.click("#homeMic");assert.equal(await p.getAttribute("#homeMic","aria-pressed"),"true");
    assert.match(await p.locator("#voiceStatus").innerText(),/^> LISTENING/);
    await p.waitForFunction(()=>window.__recording);
    await p.waitForTimeout(400);await p.click("#homeMic");
    await p.waitForFunction(()=>(project().events||[]).some(e=>e.title==="อ่านหนังสือ"&&e.dur===45));
    await p.waitForFunction(()=>window.__said.length===1);
    assert.match(spoken[0][0],/^จัด อ่านหนังสือ ไว้ \d\d:\d\d วันนี้$|ยังไม่มีช่วงว่าง/);
    assert.deepEqual(await p.evaluate(()=>window.__said[0][1]),"th-TH");
    assert.equal(await p.getAttribute("#homeMic","aria-pressed"),"false");assert.deepEqual(errors,[]);
    assert.equal(await p.locator("#voiceStatus").innerText(),"> READY · "+spoken[0][0]);
    // Voices: match a VoiceStudio profile by name (any case) and send its id; unknown names list what exists.
    await p.evaluate(async()=>speak(await runCommand("เปลี่ยนเสียงเป็น hanni (KOREA)")));
    assert.equal(await p.evaluate(()=>window.__said.length),2);
    assert.deepEqual(spoken.at(-1),["ตอนนี้ใช้เสียง Hanni (Korea) แล้ว","p1"]);
    await p.evaluate(()=>runCommand("เปลี่ยนเสียงเป็น Nobody"));
    assert.match(await p.locator("#dialogBody").innerText(),/ไม่พบเสียงชื่อ Nobody ใน VoiceStudio · เสียงที่มี: Hanni \(Korea\), Kim minji/);
    assert.equal(await p.evaluate(()=>localStorage.getItem("vesper-voice")),"p1");
    await p.evaluate(()=>runCommand("เปลี่ยนเสียง"));
    await p.getByRole("button",{name:"Hanni (Korea) · ko  ✓"}).waitFor();
    assert.deepEqual(await p.locator(".engine-list li").allInnerTexts(),["OmniVoice\nใช้งานอยู่\ncuda","VoxCPM2\nใช้ไม่ได้\nNot installed"]);
    assert.equal(await p.locator(".engine-list li.active").innerText(),"OmniVoice\nใช้งานอยู่\ncuda");
    assert.equal(await p.locator("#dialogBody .picked").count(),1);
    assert.match(await p.locator("#dialogBody").innerText(),/โมเดลถอดเสียง \(ASR\)\s+VoiceStudio ไม่ได้ส่งรายการโมเดลมา/);await p.getByRole("button",{name:/^Kim minji/}).click();
    await p.waitForFunction(()=>localStorage.getItem("vesper-voice")==="p2");
    // A voice added in VoiceStudio later shows up on the next open, with no restart.
    added.push({id:"p9",name:"New voice",language:"th"});await p.evaluate(()=>runCommand("ดูโมเดลเสียง"));
    await p.getByRole("button",{name:"New voice · th"}).waitFor();await p.click("#closeDialog");
    await p.evaluate(()=>runCommand("เปลี่ยนเสียงเป็น ค่าเริ่มต้น"));assert.equal(await p.evaluate(()=>localStorage.getItem("vesper-voice")),null);
    // Web Speech fallback from the studio sidebar button.
    ({p,spoken,errors}=await page(false,"สร้างการ์ด ไอเดียปก"));
    await p.click("#resumeProject");await p.click("#voice");
    await p.locator(".card.note",{hasText:"ไอเดียปก"}).waitFor();
    await p.waitForFunction(()=>window.__said.length===1);
    assert.deepEqual(await p.evaluate(()=>window.__said[0]),["สร้างการ์ด ไอเดียปก แล้ว","th-TH"]);assert.deepEqual(spoken,[]);assert.deepEqual(errors,[]);
    console.log("PASS voice: VoiceStudio record/transcribe/schedule/speak, Web Speech card + spoken reply");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

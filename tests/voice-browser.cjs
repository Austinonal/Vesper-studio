// Voice command end to end with a fake microphone: VoiceStudio path (record -> transcribe -> run -> speak)
// and the Web Speech fallback (webkitSpeechRecognition + speechSynthesis), both served over http as by the launcher.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER,args:["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--autoplay-policy=no-user-gesture-required"]});
  try{
    async function page(studio,heard){
      const context=await browser.newContext({permissions:["microphone"]}),p=await context.newPage(),spoken=[],errors=[];
      p.on("pageerror",e=>errors.push(e.message));
      await p.addInitScript(said=>{
        window.__said=[];speechSynthesis.speak=u=>window.__said.push([u.text,u.lang]);
        window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){setTimeout(()=>{this.onresult({results:[[{transcript:said}]]});this.onend();},50);}stop(){}};
      },heard);
      await p.route("http://localhost/**",async route=>{
        const r=route.request(),url=new URL(r.url());
        if(url.pathname==="/api/voice")return route.fulfill({json:{voicestudio:studio}});
        if(url.pathname==="/api/voice/transcribe"){assert.match(r.headers()["content-type"],/^audio\//);assert.ok(r.postDataBuffer().length>0);return route.fulfill({json:{text:heard}});}
        if(url.pathname==="/api/voice/speech"){const {text,voice}=r.postDataJSON();spoken.push(text);return route.fulfill({status:voice==="Nobody"?404:502});}
        return route.fulfill({path:process.argv[2],contentType:"text/html"});
      });
      await p.route(/^https:/,route=>route.abort());
      await p.goto("http://localhost/");return {p,spoken,errors};
    }
    // VoiceStudio: press to record, press again to stop; speech falls back to speechSynthesis when VoiceStudio TTS fails.
    let {p,spoken,errors}=await page(true,"จัดตาราง อ่านหนังสือ 45 นาที");
    await p.click("#homeMic");assert.equal(await p.getAttribute("#homeMic","aria-pressed"),"true");
    await p.waitForTimeout(400);await p.click("#homeMic");
    await p.waitForFunction(()=>(project().events||[]).some(e=>e.title==="อ่านหนังสือ"&&e.dur===45));
    await p.waitForFunction(()=>window.__said.length===1);
    assert.match(spoken[0],/^จัด อ่านหนังสือ ไว้ \d\d:\d\d วันนี้$|ยังไม่มีช่วงว่าง/);
    assert.deepEqual(await p.evaluate(()=>window.__said[0][1]),"th-TH");
    assert.equal(await p.getAttribute("#homeMic","aria-pressed"),"false");assert.deepEqual(errors,[]);
    // Switching to a voice VoiceStudio does not know: the reply says so through the fallback voice.
    await p.evaluate(async()=>speak(await runCommand("เปลี่ยนเสียงเป็น Nobody")));
    assert.equal(await p.evaluate(()=>localStorage.getItem("vesper-voice")),"Nobody");
    await p.waitForFunction(()=>window.__said.length===2);assert.match(await p.evaluate(()=>window.__said[1][0]),/^ไม่พบเสียง Nobody ใน VoiceStudio/);
    // Web Speech fallback from the studio sidebar button.
    ({p,spoken,errors}=await page(false,"สร้างการ์ด ไอเดียปก"));
    await p.click("#resumeProject");await p.click("#voice");
    await p.locator(".card.note",{hasText:"ไอเดียปก"}).waitFor();
    await p.waitForFunction(()=>window.__said.length===1);
    assert.deepEqual(await p.evaluate(()=>window.__said[0]),["สร้างการ์ด ไอเดียปก แล้ว","th-TH"]);assert.deepEqual(spoken,[]);assert.deepEqual(errors,[]);
    console.log("PASS voice: VoiceStudio record/transcribe/schedule/speak, Web Speech card + spoken reply");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

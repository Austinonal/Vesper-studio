// Vesper View: file:// fallbacks, then the YouTube-style launcher UI playing generated DASH MP4 through MediaSource.
// Needs ffmpeg on PATH to build the fixtures. Run: node tests/view-browser.cjs index.html
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const {pathToFileURL}=require("node:url");
const {resolve,join}=require("node:path");
const fs=require("node:fs");
const os=require("node:os");
const {execFileSync}=require("node:child_process");
const root=resolve(__dirname,"..");
const dir=fs.mkdtempSync(join(os.tmpdir(),"vesper-view-"));
const ff=(...args)=>execFileSync("ffmpeg",["-hide_banner","-loglevel","error","-y",...args]);
for(const h of [720,360])ff("-f","lavfi","-i",`testsrc2=size=${h*16/9}x${h}:rate=30`,"-t","40","-c:v","libx264","-profile:v","main","-pix_fmt","yuv420p","-g","60","-sc_threshold","0","-b:v","200k","-movflags","+dash+global_sidx",join(dir,`v${h}.mp4`));
ff("-f","lavfi","-i","sine=frequency=440:duration=40","-c:a","aac","-b:a","128k","-frag_duration","5000000","-movflags","+dash+global_sidx",join(dir,"a.m4a"));
ff("-f","lavfi","-i","testsrc2=size=320x180:rate=30","-f","lavfi","-i","sine=duration=40","-t","40","-c:v","libx264","-pix_fmt","yuv420p","-c:a","aac","-movflags","+faststart",join(dir,"m.mp4"));
const media={v720:"v720.mp4",v360:"v360.mp4",a:"a.m4a",m:"m.mp4"};
const rows=[{id:"_P7UZTvGkN8",title:"Jazz test",channel:"Vesper Radio",duration:"0:40",views:"1.2K views",published:"1 day ago"},{id:"M7lc1UVf-VE",title:"Second clip",channel:"Other",duration:"3:10",views:"",published:""}];
const clip={title:"Jazz test",channel:"Vesper Radio",duration:40,muxed:"/api/media/m",audio:{src:"/api/media/a",type:'audio/mp4; codecs="mp4a.40.2"'},
  video:[{src:"/api/media/v720",height:720,fps:30,type:'video/mp4; codecs="avc1.4d401f"'},{src:"/api/media/v360",height:360,fps:30,type:'video/mp4; codecs="avc1.4d401e"'}]};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER,args:["--autoplay-policy=no-user-gesture-required"]});
  try{
    const p=await browser.newPage();p.setDefaultTimeout(15000);
    const errors=[];p.on("pageerror",e=>errors.push(e.message));
    await p.context().route("https://**/*",route=>route.fulfill({contentType:"text/html",body:"<p>Frame loaded</p>"}));
    await p.goto(pathToFileURL(resolve(process.argv[2]||join(root,"index.html"))).href);
    await p.click("#quickView");
    const address=p.locator(".vv-bar input"),status=p.locator(".vv-status");
    async function open(value){await address.fill(value);await address.press("Enter");}
    await open("youtu.be/M7lc1UVf-VE");
    assert.equal(await p.locator(".view-screen a").getAttribute("href"),"https://youtu.be/M7lc1UVf-VE");
    await open("https://example.com");assert.equal(await p.locator("iframe").getAttribute("sandbox"),"allow-scripts allow-forms");
    await open("javascript:alert(1)");assert.match(await status.innerText(),/https/);
    await open("ดนตรี jazz");assert.match(await status.innerText(),/Start Vesper/);

    await p.route("http://127.0.0.1:48731/**",r=>{const f=new URL(r.request().url()).pathname.slice(1)||"index.html";return fs.existsSync(join(root,f))?r.fulfill({path:join(root,f)}):r.abort();});
    await p.route("**/api/video-search?*",r=>r.fulfill({json:rows}));
    let clipStatus=200,mediaFails=false,requested=0;
    await p.route("**/api/clip/*",r=>{requested++;return clipStatus===200?r.fulfill({json:clip}):r.fulfill({status:clipStatus,body:""});});
    await p.route("**/api/media/*",r=>{
      const key=r.request().url().split("/").pop();
      if(mediaFails&&key!=="m")return r.fulfill({status:502,body:""});
      const buf=fs.readFileSync(join(dir,media[key])),m=/bytes=(\d+)-(\d*)/.exec(r.request().headers().range||"");
      if(!m)return r.fulfill({body:buf,contentType:"video/mp4"});
      const a=+m[1],b=Math.min(m[2]?+m[2]:buf.length-1,buf.length-1);
      return r.fulfill({status:206,body:buf.subarray(a,b+1),headers:{"Content-Type":"video/mp4","Content-Range":`bytes ${a}-${b}/${buf.length}`,"Accept-Ranges":"bytes"}});
    });
    await p.goto("http://127.0.0.1:48731/");await p.locator("#quickView").click();
    await open("jazz");
    const first=p.locator(".vv-grid .vv-card").first();
    assert.match(await first.innerText(),/0:40[\s\S]*Jazz test[\s\S]*Vesper Radio[\s\S]*1\.2K views · 1 day ago/);
    await first.click();
    const video=p.locator(".view-screen video");
    const playing=(min,height)=>p.waitForFunction(([min,height])=>{const v=document.querySelector(".view-screen video");return v&&v.currentTime>min&&!v.paused&&(!height||v.videoHeight===height);},[min,height]);
    await playing(1,720);
    assert.equal(await p.locator(".vv-main h3").innerText(),"Jazz test");
    assert.equal(await p.locator(".vv-side .vv-card").count(),1);
    assert.equal(await p.locator(".vv-tools a").getAttribute("href"),"https://youtu.be/_P7UZTvGkN8");
    assert.deepEqual(await p.locator(".vv-tools select option").allInnerTexts(),["720p HD","360p"]);
    assert.ok(await video.evaluate(v=>v.src.startsWith("blob:")),"plays through MediaSource");
    await video.evaluate(v=>{v.currentTime=30;});await playing(30.5,720);
    await p.locator(".vv-tools select").selectOption({label:"360p"});await playing(30.5,360);
    await video.evaluate(v=>{v.currentTime=38;});
    await p.waitForFunction(()=>document.querySelector(".view-screen video").ended);

    await p.reload();await p.locator("#quickView").click();await p.locator(".vv-grid .vv-card").first().waitFor();
    assert.equal(await address.inputValue(),"jazz");
    mediaFails=true;await p.locator(".vv-grid .vv-card").first().click();
    await p.waitForFunction(()=>document.querySelector(".view-screen video")?.src.endsWith("/api/media/m"));
    await playing(1);assert.match(await status.innerText(),/สำรอง/);

    clipStatus=502;const before=requested;
    await p.locator(".vv-side .vv-card").first().click();
    await p.getByText("โหลดสตรีมไม่ได้ ลองอีกครั้งหรือเปิดคลิปบน YouTube",{exact:true}).waitFor();
    assert.equal(requested,before+1);assert.equal(await p.locator(".vv-main h3").innerText(),"Second clip");
    await p.click("#closeDialog");await p.locator(".view-screen > *").waitFor({state:"detached"});
    await p.goto("http://127.0.0.1:48731/");await p.fill("#homePrompt","ดูคลิป piano");await p.press("#homePrompt","Enter");
    await p.locator(".vv-grid .vv-card").first().waitFor();assert.equal(await address.inputValue(),"piano");
    assert.deepEqual(errors,[]);
  }finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});

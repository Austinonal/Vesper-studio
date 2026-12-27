/* Android shell. Reuse the existing actions, workspace state and theme. */
(() => {
 const get=id=>document.getElementById(id)
 if(!window.SpeechRecognition&&!window.webkitSpeechRecognition)get('homeMic').hidden=true
 const icon=d=>'<svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>'
 const paths={
 home:'M3 10l9-7 9 7v11h-6v-7H9v7H3z',
 work:'M3 4h8v7H3zM15 4h6v12h-6zM3 15h8v5H3z',
 map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
 enigma:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z',
 menu:'M3 5h18M3 12h18M3 19h18',
 alert:'M4 17h16l-2-3V9a6 6 0 00-12 0v5zM10 20q2 3 4 0',
 search:'M17 17l5 5M18 10a8 8 0 11-16 0 8 8 0 0116 0',
 note:'M5 3h10l4 4v14H5zM9 11h6M12 8v6M9 17h5',
 pdf:'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h4',
 cal:'M3 5h18v16H3zM7 3v4M17 3v4M3 10h18M8 15h2'
 }
 // Keep desktop handlers intact in the shared assets.
 const startApp=window.start,restore=window.importBackup
 document.body.classList.add('booting')
 window.start=async()=>{
   try{await startApp()}finally{document.body.classList.remove('booting')}
 }
 window.importBackup=(backup,open=true)=>{
   restore(backup,open)
   if(open)enterStudio()
 }
 window.openLink=async url=>{
   if(!/^https?:\/\//i.test(url))throw Error('Unsupported link')
   location.assign(url)
 }
 const dock=el('nav');dock.id='mobileDock';dock.setAttribute('aria-label','แถบเมนูหลัก')
 const sheet=el('dialog');sheet.id='mobileSheet';sheet.setAttribute('aria-label','เมนูเพิ่มเติม')
 document.body.append(dock,sheet)
 const btn=(name,label,fn)=>{
   const b=el('button');b.innerHTML=icon(paths[name]);b.append(el('span','',label));b.onclick=fn;return b
 }
 const launch=room=>{
   if(!room||!document.body.classList.contains('at-home')){
    openHome()
    if(!document.body.classList.contains('at-home'))return
   }
   if(room)enigmaPage(room==='map'?'oshima':'')
   get('homePage').scrollTop=0
 }
 const home=btn('home','หน้าแรก',()=>launch(''))
 const work=btn('work','พื้นที่งาน',()=>get('railWorkspaces').click())
 const map=btn('map','Oshima',()=>launch('map'))
 const enigma=btn('enigma','Enigma',()=>launch('enigma'))
 const more=btn('menu','เพิ่มเติม',()=>sheet.showModal())
 dock.append(home,work,map,enigma,more)
 const close=el('button','','×');close.setAttribute('aria-label','ปิดเมนู');close.onclick=()=>sheet.close()
 const head=el('div','windowhead');head.append(el('h2','','เครื่องมือและเมนู'),close)
 const grid=el('div','mobileGrid')
 for(const [id,name] of [['railCalendar','ปฏิทิน'],['railLibrary','คลังไฟล์'],['railTools','เครื่องมือ'],['quickView','Trela View'],['railTrace','Trace'],['railPantip','Social'],['railAlerts','แจ้งเตือน'],['railSettings','ตั้งค่า'],['backup','ส่งออกพื้นที่งาน'],['restore','นำเข้าพื้นที่งาน']]){
   const b=el('button'),src=get(id)
   if(src.querySelector('svg'))b.append(src.querySelector('svg').cloneNode(true))
   else b.innerHTML=icon(id==='backup'?'M12 16V3M6 9l6-6 6 6M4 16v5h16v-5':'M12 3v13M6 10l6 6 6-6M4 16v5h16v-5')
   b.append(el('span','',name))
   b.onclick=()=>{sheet.close();src.click()}
   grid.append(b)
 }
 sheet.append(head,grid)
 sheet.onclick=e=>{if(e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top)sheet.close()}
 const tools=el('div');tools.id='mobileTop'
 for(const [key,name,id] of [['search','ค้นหาคำสั่ง','commands'],['alert','แจ้งเตือน','railAlerts']]){
   const b=btn(key,'',()=>get(id).click());b.setAttribute('aria-label',name);tools.append(b)
 }
 document.querySelector('header').append(tools)
 for(const [id,key] of [['quickNote','note'],['quickPDF','pdf'],['quickCalendar','cal']]){
   get(id).insertAdjacentHTML('afterbegin',icon(paths[key]))
 }
 const projects=get('projects')
 new MutationObserver(()=>{
   const active=projects.querySelector('.current')
   if(active)projects.scrollLeft=active.offsetLeft
 }).observe(projects,{childList:true})
 function update(){
   const cls=document.body.classList,room=get('enigmaPage')?.dataset.room
   if(!cls.contains('at-home')){
     if(cls.contains('at-enigma'))closeEnigma()
     if(cls.contains('at-pantip'))closePantip()
   }
   const selected=!cls.contains('at-home')?work:cls.contains('at-enigma')?(room==='oshima'?map:enigma):cls.contains('at-pantip')?more:home
   for(const b of dock.children)b.setAttribute('aria-current',b===selected?'page':'false')
 }
 new MutationObserver(update).observe(document.body,{attributes:true,subtree:true,attributeFilter:['class','data-room']})
 update()
 window.mobileBack=()=>{
   const frame=document.querySelector('#enigmaPage:not([hidden]) iframe')
   const nested=frame?.contentDocument?.querySelector('dialog[open]')
   if(nested){nested.close();return true}
   const modal=document.querySelector('dialog[open]')
   if(modal){modal.close();return true}
   if(!document.body.classList.contains('at-home')){
    if(!get('editor').hidden)get('closeEditor').click()
    else openHome()
    return true
   }
   if(document.body.classList.contains('at-enigma')&&get('enigmaPage').dataset.room){launch('enigma');return true}
   if(document.body.matches('.at-enigma,.at-pantip')){launch('');return true}
   return false
 }
 let port,job
 window.addEventListener('message',event=>{
   if(event.source||event.data!=='trela-export'||!event.ports.length||port)return
   port=event.ports[0]
   port.onmessage=async({data})=>{
     if(data!=='next'){job=null;return}
     if(!job)return
     if(job.offset>=job.blob.size){port.postMessage('end');return}
     try{
       const part=await job.blob.slice(job.offset,job.offset+32768).arrayBuffer()
       job.offset+=part.byteLength
       port.postMessage(btoa(String.fromCharCode(...new Uint8Array(part))))
     }catch{port.postMessage('abort')}
   }
 })
 if(location.host==='appassets.androidplatform.net')window.saveBlob=(blob,name)=>{
   if(!port||job){alert('กรุณารอสักครู่แล้วลองใหม่');return}
   job={blob,offset:0}
   port.postMessage(JSON.stringify({name,mime:blob.type.split(';')[0]||'application/octet-stream'}))
 }
})()

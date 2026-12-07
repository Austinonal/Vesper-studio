# Vesper Studio · ข้อกำหนดและแผนพัฒนา
## งานที่ต้องทำให้จบในหนึ่งช่วงการทำงาน
นักออกแบบคนเดียวรวบรวมภาพอ้างอิงและบันทึกบนกระดานเดียวกัน เปิดบันทึกข้างกระดาน จัดวางงาน แล้วกลับมาทำต่อที่ตำแหน่งเดิม ความสำเร็จของ MVP วัดจากการส่งออกโปรเจกต์และเปิดในโปรไฟล์ใหม่โดยยังเห็นภาพ ข้อความ และตำแหน่งเดิม

## ลำดับผลิตภัณฑ์และเกณฑ์รับงาน
|ระยะ|ขอบเขตและลำดับ|เกณฑ์ผ่านก่อนประกาศเสร็จ|
|---|---|---|
|0 รากฐาน|P0 schema, repository, storage, permission contract|ข้อมูลที่ schema ผิดต้องถูกปฏิเสธก่อนเขียน และไฟล์ทดสอบต้องกู้ได้|
|1 โต๊ะทำงาน|P0 Windows shell, สลับโปรเจกต์, canvas pan/zoom, notes, files, undo/redo, command palette, assistant|สร้างสองงาน แก้ไข ย้ายการ์ด สลับงาน เปิดใหม่ นำเข้า backup ใน browser profile ว่าง แล้วเทียบเนื้อหาและไฟล์|
|2 เครื่องมือสร้าง|P1 vector paths, แรงกดปากกา, rich text, named snapshots, tags/backlinks, graph, asset dedup|undo เส้นวาดหนึ่งเส้นได้ กู้เวอร์ชันชื่อเดิมเป็นสำเนา และหาแหล่งที่มาของภาพได้|
|3 ระบบอัจฉริยะ|P1 provider routing, semantic index, project memory, workflow trigger/condition/action และ logs|preview การเปลี่ยนแปลงและยกเลิกได้ ข้าม permission แล้วต้องไม่มีผลข้างเคียง|
|4 ห้องทดลอง|P2 glTF inspection/transform, code preview แบบ sandbox, timeline และ branch|เปิดตัวอย่างแต่ละชนิดเฉพาะเมื่อเรียกใช้ แยก branch ได้โดยต้นฉบับเหมือนเดิม|
|5 รุ่นเผยแพร่|P1 installer, crash recovery, accessibility audit, benchmark บนอุปกรณ์อ้างอิง|ติดตั้ง/ถอนบน Windows VM ใหม่ กู้ข้อมูลหลังปิดกะทันหัน ตรวจ keyboard/screen reader และผ่านงบทรัพยากร|

ข้อเสนอเพิ่มที่คุ้มก่อนทำ editor ใหญ่คือรายงาน asset ที่ไม่ได้ใช้กับการเตือนสำรองหลังแก้งานหลายครั้ง จัดเป็น backlog ทั้งคู่ สำหรับ advanced labs ให้เริ่มจากการตรวจแบบจำลองและส่งต่อโปรแกรมเฉพาะทาง การคำนวณเชิงวิศวกรรมต้องผ่านการตรวจความถูกต้องอีกโครงการหนึ่ง

## การตัดสินใจทางสถาปัตยกรรม
Windows เปิด Edge/Chrome app window ผ่าน Python standard library ที่ให้บริการเฉพาะ loopback เว็บเดียวกันใช้บน GitHub Pages ได้ การใช้ WebView ของเครื่องลดการจัดส่ง runtime เมื่อเทียบกับ Electron ส่วน Tauri ให้ filesystem และ packaging ที่เหมาะกับระยะ installer แต่เพิ่ม Rust toolchain และ IPC ที่ MVP ยังไม่ต้องใช้ Vanilla DOM ช่วยให้การ์ดและ controls รับ focus ตามปกติ เปรียบเทียบกับ React ที่จะคุ้มเมื่อ editor state ซับซ้อนขึ้น Canvas 2D วาด optical plate ส่วนข้อความยังเลือกและแก้ด้วย native controls
IndexedDB เก็บ Blob แยกจาก metadata และ commit แบบ transaction SQLite/FTS เหมาะกับการค้นหาข้ามคลังขนาดใหญ่ ระยะแรกใช้ substring search ใน workspace ที่เปิด แผนสำหรับ raster ใช้ Canvas/OffscreenCanvas, vector ใช้ SVG, 3D พิจารณา Three.js และ code editor พิจารณา CodeMirror ก่อนเพิ่ม dependency ต้องตรวจ license, upstream maintenance และ security advisories ณ เวลานำเข้า งาน indexing/thumbnail ขนาดใหญ่ย้ายไป Worker เมื่อวัดแล้วมี long task เกิน 50 ms ระบบเริ่มต้นไม่ใช้ third-party runtime package

```mermaid
flowchart LR
  Shell --> Commands
  Board --> Commands
  Inspector --> Commands
  Commands --> Objects
  Objects --> IndexedDB
  Library --> Objects
  Assistant --> Preview
  Preview --> Commands
  Backup --> Objects
  Assistant --> LocalModel
```

## Object engine และฐานข้อมูล
Object v1 มี id เฉพาะใน workspace, kind (note, study, file), title, body, x/y, asset reference สำหรับ file การ์ดและ inspector แก้ object เดียวกัน ใช้ revision ระดับ desktop กัน stale write และ snapshot เป็น checkpoint ของการแก้แต่ละครั้งใน undo stack การ render และ persistence เกิดหลัง commit ของ command หนึ่งครั้ง การย้ายกระดานหรือเปิด inspector บันทึก session แยกจากประวัติการแก้เนื้อหา
IndexedDB stores คือ state (desktop หนึ่งรายการ), assets (Blob ต่อ UUID) และธุรกรรมต้องเสร็จก่อนขึ้นสถานะ saved Backup v1 เก็บ workspace เดียวกับตารางไฟล์แบบ base64 เฉพาะตอนแลกเปลี่ยน นำเข้าเป็น workspace ใหม่และจัดสรร asset IDs ใหม่ User controls ข้อมูลใน browser profile การล้าง profile ต้องอาศัยไฟล์ backup ในการกู้

## Window และ interaction
แต่ละ workspace เป็น project desktop ของตัวเอง จำ pan/zoom การเลือกและตำแหน่ง editor เปิด inspector แบบลอย ย้าย ย่อขยาย หรือ dock ขวาได้ การย้ายการ์ดและ pan ใช้ pointer capture คีย์บอร์ดใช้ palette, Tab, Enter และปุ่มลูกศร Theme มี dark/light ตัวอย่างบนกระดานเป็น optical study ที่แก้ชื่อ/จดบันทึกได้
```
brand     | workspace / name                      commands
projects  | project title                       add object
          | Canvas   Library
          |      optical study   note      [editor window]
          |                         note
theme     | zoom / fit                         save status
```
สีฐาน carbon #0d151b, panel #15232c, line #324952, phosphor #8ce6da, annotation #eabf83 ตัวอักษร system sans สำหรับการอ่านและ monospace สำหรับค่าที่ใช้วัด จุดเด่นคือ plate รูปเลนส์ที่วาดเองบนกระดาน เก็บเส้นกรอบ HUD ไว้รอบเครื่องมือ ลดกรอบซ้อนบนการ์ดข้อความ ใช้ความต่างของน้ำหนักตัวอักษรและตำแหน่งแยก hierarchy ธีมได้แรงบันดาลใจจาก [Territory Studio](https://territorystudio.com/project/spider-man-far-from-home/) และใช้แนวทางจัดลำดับสายตาจาก [Anthropic frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) ภาพและชื่อในแอปเป็นงานใหม่

## AI และ plugin contract
Local digest จัดอันดับประโยคจากข้อความบนกระดานโดยใช้คำที่ปรากฏซ้ำ Optional Ollama ใช้ chat adapter ผ่าน launcher ผู้ใช้ตรวจข้อความและชื่อ model ก่อนส่งทุกครั้ง ส่งเฉพาะข้อความใน preview คำตอบเป็น draft การเพิ่มเป็น note เป็นอีกคำสั่งหนึ่งที่ undo ได้ ไม่มีสิทธิ์เรียก shell อ่านไฟล์หรือแก้เอกสารเอง
สัญญาสำหรับ plugin ในอนาคตคือ manifest {apiVersion:1,id,contributes,permissions} โดย contributes ระบุ objectType/editor/command/importer และ permissions จำกัดเป็น readSelection, proposeObjects หรือ userPickedFile เท่านั้น Host ตรวจ version และ capability ก่อน dispatch ไป Worker หรือ sandboxed iframe ตรวจ schema ผลลัพธ์ก่อนแสดง preview การโหลด plugin ภายนอกยังอยู่ใน roadmap

## Threat model และขีดจำกัด
ข้อมูลนำเข้าเป็น untrusted data แสดงข้อความด้วย textContent และ raster preview เฉพาะชนิดที่กำหนด ไม่ execute script จากไฟล์ จำกัดขนาด รูปแบบ และจำนวนวัตถุตอน import ป้องกัน memory exhaustion ฝั่ง HTTP ให้บริการเฉพาะไฟล์แอป ตรวจ origin/host ก่อนติดต่อ local model ไม่มี API key หรือบัญชี cloud ผู้เข้าถึง Windows profile เดียวกันเข้าถึงข้อมูลได้ ข้อมูลไม่ได้เข้ารหัสระดับแอป ขอบเขตต้นแบบเป็น single-user/single-writer และควร export ก่อนย้าย origin หรือ browser
เป้าหมายทดสอบ performance ที่ยังต้องวัดบนเครื่องอ้างอิง Windows RAM 8 GB คือเปิด workspace 100 objects ภายใน 2 s, pan p95 < 32 ms วัดด้วย requestAnimationFrame 300 frames, idle ไม่มี animation loop ตรวจ Performance trace 30 s เริ่มจาก DOM ต่อ object และเพิ่ม viewport culling เมื่อ benchmark ไม่ผ่าน
โครงสร้าง repo ใช้ index.html, style.css, app.js สำหรับ UI, model.js สำหรับ validation/serialization, launch.py สำหรับ desktop และ local model, tests/ สำหรับ regression เอกสาร README ระบุวิธีรันและขอบเขตการทดสอบ รายการ acceptance ระยะ 2–5 เป็นแผนงาน

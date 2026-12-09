# Vesper Studio

Creative workspace แบบ local-first สำหรับคนที่เริ่มงานจาก reference และโน้ต บนกระดานเดียวกันคุณลากภาพไว้ข้างแนวคิด เปิด editor เพื่อเขียนรายละเอียด แล้วส่งทั้งโปรเจกต์ให้คนอื่นเปิดต่อได้ ตัวอย่าง **Optics lab** ใช้ภาพเลนส์แบบ exploded view ที่วาดขึ้นในแอปเอง

![Vesper Studio เปิดกระดาน Optics lab](docs/workspace.png)

> เจอปัญหาตอนใช้งาน ดู [AI-HELP-TH.md](AI-HELP-TH.md) ว่าต้องพิมพ์บอก AI ว่าอะไร

## เปิดบน Windows

1. แตก ZIP ลงโฟลเดอร์ที่เขียนไฟล์ได้
2. ใช้ Python 3.9 ขึ้นไป และ Microsoft Edge หรือ Google Chrome ที่มีอยู่บนเครื่อง
3. ดับเบิลคลิก **Start Vesper.cmd** แล้วเปิดหน้าต่าง launcher ค้างไว้ระหว่างทำงาน อีกทางคือรัน `python launch.py` จากโฟลเดอร์นี้ ถ้าไม่มี Edge/Chrome launcher จะเปิด default browser
4. กด **New note** เขียนชื่อและข้อความแล้วกด **Save** ลากการ์ดเพื่อย้าย ลากพื้นที่ว่างเพื่อ pan และหมุนล้อเพื่อ zoom
5. กด **Export workspace** เพื่อเก็บไฟล์ .vesper.json ที่มีทั้งเนื้อหาและไฟล์แนบ การกด **Import workspace** สร้างสำเนาใหม่ทุกครั้ง

Launcher ใช้ Python standard library และให้บริการที่ `http://127.0.0.1:48731` ตัวแอปทำงานออฟไลน์ บันทึกใน IndexedDB ของ browser profile ที่เปิดอยู่ ปิดหน้าต่าง launcher ด้วย Ctrl+C หลังใช้งานเสร็จ การย้ายไป browser, profile, host หรือ port อื่นต้อง import backup เข้าฝั่งใหม่ กด Save ใน editor และรอสถานะ Saved locally ก่อนปิด

## นำขึ้น GitHub

แตก ZIP แล้วนำ **เนื้อหาข้างใน** ไปไว้ที่ root ของ repository ผ่าน Git หรือ Upload files โดยคงโครงสร้างโฟลเดอร์ไว้ ผู้รับ clone แล้วเปิด launcher ได้เลย สำหรับเว็บเดโม ให้ใช้ GitHub Pages ที่ publish จาก branch และโฟลเดอร์ root ซึ่งมี index.html ให้เรียกใช้งานได้ตรง ๆ ฟีเจอร์ Ollama ใช้กับ Python launcher บนเครื่อง ส่วน Pages ใช้ canvas, local digest และ backup ได้ ข้อมูลโปรเจกต์ที่ผู้ใช้สร้างอยู่ใน browser ของแต่ละคน

## การใช้งาน

|งาน|วิธีใช้|
|---|---|
|หลายโปรเจกต์|กด + ใน Workspaces แต่ละกระดานเก็บมุมมอง แท็บ และตำแหน่ง editor ของตัวเอง|
|จัดวาง|คลิกการ์ดเพื่อเปิด editor ลากชื่อ Object editor เพื่อย้าย ลากมุมขวาล่างเพื่อปรับขนาด กด Dock/Float เพื่อชิดขวาหรือปล่อยลอย|
|ไฟล์|Add file รับไฟล์สูงสุด 6 MiB ต่อไฟล์ รวม 18 MiB ต่อ workspace ภาพ PNG/JPEG/WebP/GIF มี preview ชนิดอื่นบันทึกต้นฉบับกลับได้ผ่าน Save file|
|ค้นหา|Library ค้นทั้งชื่อและเนื้อหา Ctrl+K ค้นคำสั่งหรือเปิด object ตามชื่อ|
|คีย์บอร์ด|Tab เลือกการ์ด Enter เปิด ลูกศรย้ายการ์ดทีละ 10 หน่วย Ctrl+S บันทึก editor และ Esc ปิด Ctrl+Z / Ctrl+Y ย้อนหรือทำซ้ำเมื่ออยู่นอกช่องพิมพ์|
|ผู้ช่วย|Studio assistant สร้าง digest แบบคัดประโยคพร้อมชื่อแหล่งที่มา แก้ draft แล้วจึงกด Add draft as note|
|โมเดลภาษา|ถ้าเครื่องมี Ollama ที่เปิด service บน port 11434 และดาวน์โหลดโมเดลไว้แล้ว เปิด Use a local language model ใส่ชื่อโมเดล local ที่ติดตั้งไว้ ตรวจข้อความแล้วกด Send preview การสรุปแบบปกติใช้ได้โดยไม่ต้องติดตั้งโมเดล|

### คำสั่งในช่องพิมพ์หน้าแรก

ตัวแยกคำสั่ง (`routeCommand` ใน `copilot.js`) ใช้ Regex ล้วน ไม่เรียก AI และไม่มีไลบรารีเพิ่ม มันแยกแต่ละคำสั่งเป็นการกระทำ (intent) กับข้อความเป้าหมาย (entity)

| พิมพ์ | ผล |
|---|---|
| `หาข้อมูล ดาวอังคาร` / `what is Fuse.js` | ดึงบทนำจาก Wikipedia (ภาษาไทยถ้ามีตัวอักษรไทย ไม่เช่นนั้นภาษาอังกฤษ) แล้วแสดงเป็นร่างที่บันทึกเป็นโน้ตได้ |
| `เปิดเพลง lofi` / `play lofi` | เปิด Vesper View แล้วค้นคลิป |
| `เปิด https://…` | เปิดลิงก์ในเบราว์เซอร์หลักของเครื่อง |
| `จดโน้ต ไอเดีย` / `สรุป` | สร้างโน้ต / สรุปกระดานด้วย Project copilot |

ต่อหลายคำสั่งด้วย `แล้ว`, `จากนั้น`, `then` หรือ `->` เช่น `หาข้อมูลดาวอังคาร แล้วสรุป แล้วจดโน้ต` คำสั่งถัดไปจะใช้ผลของคำสั่งก่อนหน้า การหาข้อมูลจาก Wikipedia ต้องเปิดผ่าน Start Vesper.cmd (`/api/wiki` และ `/api/open` ใน `launch.py` ใช้แค่ Python standard library)

### สั่งงานด้วยเสียง

กดปุ่ม 🎙 ในช่องพิมพ์หน้าแรก หรือ "Voice command" ในแถบด้านข้าง แล้วพูดคำสั่งเดียวกับตารางข้างบน กดอีกครั้งเพื่อหยุดฟัง ระบบจะส่งข้อความที่ได้เข้าตัวแยกคำสั่ง แล้วพูดตอบสั้นๆ เมื่อทำเสร็จ คำสั่งเสียงเพิ่มเติม:

| พูด | ผล |
|---|---|
| `สร้างการ์ด ไอเดียปก` / `new card …` | สร้างการ์ดโน้ตบนกระดานทันที |
| `จัดตาราง อ่านหนังสือ 45 นาที` / `schedule …` | เพิ่มงานลงปฏิทินวันนี้ ตัววางแผนหาช่วงว่างให้ (ไม่ระบุนาทีจะใช้ 30 นาที) |

- **ไม่ได้ต่อ VoiceStudio:** ใช้ Web Speech API ของเบราว์เซอร์ ฟังเป็นภาษาไทย (th-TH) และพูดตอบด้วย `speechSynthesis` ใน Chrome/Edge การถอดเสียงแบบนี้ส่งเสียงไปประมวลผลที่เซิร์ฟเวอร์ของผู้ผลิตเบราว์เซอร์
- **ต่อ VoiceStudio:** ถ้าเปิดแอป VoiceStudio ในเครื่องไว้ ให้ตั้งค่าที่อยู่ของมันครั้งเดียว แล้วเปิด Vesper ใหม่ เสียงจะถอดและพูดตอบในเครื่องทั้งหมด ผ่าน `/v1/audio/transcriptions` และ `/v1/audio/speech` ของ VoiceStudio (ถ้า VoiceStudio ไม่ตอบ จะกลับไปใช้เสียงของเบราว์เซอร์เอง)

```
setx VOICESTUDIO_URL http://127.0.0.1:PORT
```

หรือรัน `python launch.py --voicestudio http://127.0.0.1:PORT` รับเฉพาะที่อยู่ในเครื่อง (127.0.0.1 หรือ localhost) เพราะ VoiceStudio ไม่ขอรหัสเฉพาะการเรียกจากในเครื่อง

## ขอบเขตของรุ่น 0.1

รุ่นนี้เป็น **foundation และ working MVP** UI ใช้ภาษาอังกฤษและรองรับเนื้อหา Unicode รวมภาษาไทย Undo/redo เก็บ 40 การแก้ไขต่อ workspace ใน session ปัจจุบัน ไฟล์ backup เป็น checkpoint ที่พกพาได้ รุ่นนี้ยังไม่มี installer, rich-text layout, multi-user sync, timeline, semantic search, 3D mesh editor หรือ runtime สำหรับ plugin ภายนอก ภาพเลนส์เป็นภาพอธิบายที่วาดด้วย Canvas 2D ขีดจำกัดคือ 500 objects ต่อกระดานและ editor ที่เปิดได้ครั้งละหนึ่งรายการ
เปิดหน้าต่างหลักหนึ่งหน้าต่อ origin การเขียนจากหน้าต่างที่ใช้ revision เก่าจะหยุดและแจ้งเตือน เมื่อเบราว์เซอร์พื้นที่เต็มหรือข้อมูลถูกล้างต้องใช้ backup ที่แยกเก็บไว้ การลบ file card ยังเก็บ blob ในฐานข้อมูลภายในเพื่อรองรับ undo โปรเจกต์ที่ export จะพกเฉพาะไฟล์ที่ยังอ้างถึง

- [สเปกผลิตภัณฑ์ฉบับเต็ม](docs/PRODUCT-BRIEF.md)
- [สถาปัตยกรรม UX ขอบเขต permission และเกณฑ์ผ่านแต่ละระยะ](DESIGN.md)
- [ที่มาของงานออกแบบ E.D.I.T.H.](https://territorystudio.com/project/spider-man-far-from-home/) และ [สกิล frontend-design ของ Anthropic](https://github.com/anthropics/skills/tree/main/skills/frontend-design)

## ตรวจสอบ

ใช้ Node.js 22+ สำหรับ model tests และ Python สำหรับ HTTP handler tests

```sh
node --test tests/model.test.js
python tests/test_launcher.py
```

ชุด browser regression ใช้ Playwright เฉพาะตอนทดสอบ ติดตั้งใน checkout สำหรับพัฒนาแล้วรัน

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser.cjs
```

Browser test ให้ Chromium โหลดไฟล์จริงผ่าน intercepted static origin ตรวจการลาก/แก้ไข, undo/redo, สลับโปรเจกต์, บันทึกหลัง reload และ restore ใน profile ว่างพร้อมเทียบ byte ของไฟล์แนบ ตั้ง VESPER_BROWSER ได้เพื่อเลือก executable ของ Chrome หรือ Edge ส่วน tests/test_launcher.py ทดสอบ allowlist, origin และรูปแบบคำตอบจาก Ollama โดยใช้ mock การทดสอบนี้ไม่ได้วัดคุณภาพการตอบของโมเดลจริง
## Studio tools ในรุ่น 0.2

กด Studio tools บนแถบด้านบน หรือค้นเครื่องมือด้วย Ctrl+K

- Project copilot รองรับคำสั่งไทยและอังกฤษ เช่น สรุป วางแผน เช็กลิสต์ ค้นหา และลิงก์ เลือกทั้งกระดานหรือการ์ดปัจจุบันแล้วตรวจร่างก่อนบันทึก
- Image workshop ครอบภาพ ปรับขนาด หมุน กลับด้าน และแปลงรูปเป็น PNG, JPEG หรือ WebP พร้อมบันทึกเป็นการ์ดหรือดาวน์โหลด
- Text & data มี 11 คำสั่ง ครอบคลุม JSON, Unicode Base64, URL, SHA-256, นับคำ และจัดบรรทัด ใช้ผลลัพธ์เป็น input ขั้นต่อไปได้
- QR code studio สร้าง QR และดาวน์โหลด PNG ส่วน Compare drafts แสดงความต่างของข้อความสองฉบับ ไลบรารีทั้งสองรวมอยู่ใน vendor พร้อมประกาศสิทธิ์
- ใช้ Python รัน package_release.py ตามด้วย path โฟลเดอร์ปลายทางนอก repo เพื่อสร้าง HTML ออฟไลน์และ ZIP

แนวทางเลือกเครื่องมืออิง [JellyKit](https://jellykit.net/) ฟังก์ชันภาพและข้อความเขียนสำหรับ Vesper ส่วน QR และ diff ใช้โค้ดจาก [qrcode-terminal](https://github.com/gtanner/qrcode-terminal) และ [jsdiff](https://github.com/kpdecker/jsdiff)
## รุ่น 0.3

New note เปิดร่างให้เลือกแนบภาพหรือสร้างโน้ตข้อความได้ ย้อนมาเพิ่มหรือเปลี่ยนภาพโดยเปิดโน้ต เลือกไฟล์แล้ว Save ปุ่ม Image & design ใช้เปลี่ยนสีจากชุด Open Color หรือนำชื่อ ข้อความ และรูปไปจัดเป็นโปสเตอร์ PNG สามขนาด ข้อความยาวจะถูกตัดให้พอดีกับพื้นที่ ปุ่ม Arrows เลือกโน้ตปลายทางและทิศหัวลูกศร เปลี่ยนหรือลบเส้นได้จากโน้ตต้นทาง

Calendar เปิดปฏิทินรายเดือนของ workspace คลิกวันที่เพื่อเพิ่มงานหรือคลิกงานเพื่อแก้ไข งานแบบ Flexible จะถูกเรียงตาม deadline, priority และพลังงาน รอบวันเริ่ม 09:00–18:00 มี buffer 5 นาที Adapt plan รับเหตุการณ์เปลี่ยน 9 แบบ แสดงกลยุทธ์ที่ใช้ได้จริงและรายการก่อน/หลังให้ตรวจ แล้วจึง Apply ปฏิทินเป็นข้อมูลในเครื่องและใช้วันที่กับเวลาท้องถิ่น

schedule.js ใช้เฉพาะกลไกจัดเวลาจาก www/engine.js ใน retake-planner.zip ได้แก่ findSlot, plan, replanDay, retakeTime, score, timeTips, previewTime ส่วน planner.js นำขั้นตอน applyTime จาก www/app.js มาประยุกต์กับ transaction ของ workspace เมื่อเกินวัน กลไกค้นหาวันว่างภายใน 7 วัน ถ้าไม่ได้ช่องที่เหมาะสม งานจะคงแสดงเป็น Unscheduled ในวันที่รองรับ การส่งออก workspace รวมตาราง ลูกศร และรูปแนบ
## รุ่น 0.4 · PDF reader

Studio tools → PDF reader เปิดไฟล์จากเครื่องหรือการ์ดไฟล์ อ่านและคัดประโยคสำคัญอัตโนมัติแยกตามหน้า เลือกภาษาต้นฉบับและปลายทางก่อนกดแปลทุกหน้า ค่าเริ่มต้น English → ไทย ปุ่มหยุดเก็บหน้าที่แปลเสร็จแล้วไว้ระหว่างที่หน้าต่างยังเปิดอยู่ บันทึกหน้าเป็นโน้ตหรือดาวน์โหลดผลการอ่านก่อนปิด
ใช้ Mozilla PDF.js 5.6.205 (Apache-2.0, vendor/LICENSE) และ Chrome Translator API โมเดลภาษาบางคู่ต้องดาวน์โหลดก่อนครั้งแรก การคัดประโยคและไฮไลต์ใช้ข้อความที่สกัดได้ ตารางหรือหลายคอลัมน์อาจเรียงต่างจากภาพต้นฉบับ หน้าที่เป็นภาพสแกนต้องผ่าน OCR ก่อน ขอบเขตต่อไฟล์ 32 MiB, 400 หน้า และข้อความรวม 2 ล้านตัวอักษร

ปุ่ม **แก้ไของค์ประกอบในหน้านี้** ตรวจจับข้อความและรูปภาพในหน้าปัจจุบัน โหมดแก้ข้อความให้พิมพ์ทับได้ทันที โหมดย้าย/ลบให้ลากหรือกด Delete และเพิ่มข้อความใหม่ได้ ผลลัพธ์บันทึกเป็นภาพ PNG ของหน้านั้น (ดาวน์โหลดหรือวางบนกระดาน) ไฟล์ PDF ต้นฉบับไม่ถูกแก้ ข้อความที่แก้ใช้ฟอนต์ของแอปแทนฟอนต์เดิม

[คู่มือ PDF Reader ภาษาไทยและการแปลครั้งแรก](PDF-QUICKSTART-TH.txt)

Browser tests ของ PDF reader และหน้าอื่นรันกับไฟล์ที่ package แล้ว: `python package_release.py dist` แล้ว `node tests/pdf-browser.cjs dist/Vesper-Studio-Web.html` ส่วน `tests/view-browser.cjs` ต้องมี ffmpeg

## หน้าแรกและข่าวรายวัน v0.5

เปิด Start Vesper.cmd เพื่อให้ launcher ดึง RSS ของมติชนและ BBC News World ให้หน้า Home ผ่านเครือข่ายของเครื่อง เลือกข่าวไทยหรือต่างประเทศได้ คอลัมน์แสดงพาดหัว วันเวลาเผยแพร่ และลิงก์ไปต้นฉบับ ข่าวไทยกรองเฉพาะข่าวภูมิภาค ข่าวต่างประเทศใช้ภาษาอังกฤษ แอปจำหมวดล่าสุดและเก็บพาดหัวล่าสุดไว้เมื่อออฟไลน์ โหลดใหม่เมื่อเปิดหน้าหากข้อมูลเกินหนึ่งชั่วโมง หรือเมื่อกลับมาใช้งานหลังครบชั่วโมง กดโหลดใหม่เพื่อเช็กทันที เมื่อเปิด HTML โดยตรงหรือใช้ GitHub Pages การอ่านฟีดขึ้นอยู่กับการอนุญาตข้ามเว็บไซต์ของสำนักข่าว หากโหลดไม่ได้ให้ใช้ launcher หรือเปิดลิงก์สำนักข่าว คลิกโลโก้ Vesper Studio เพื่อกลับหน้า Home
แท็บเกาหลีใต้ใช้ฟีด National ของ Yonhap และแท็บญี่ปุ่นคัดหมวดข่าวในประเทศ การเมือง และอาชญากรรมจาก Japan Today ทั้งสองหมวดแสดงพาดหัวภาษาอังกฤษตามต้นฉบับ

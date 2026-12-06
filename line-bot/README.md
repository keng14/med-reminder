# บอท LINE ครอบครัว · Family LINE bot

แอปบนมือถือส่ง "ชื่อ ชื่อยา เวลา ติ๊กแล้วหรือยัง" ของวันนี้และอีก 2 วันข้างหน้าไปที่เซิร์ฟเวอร์เล็ก ๆ (Cloudflare Worker ฟรี)
เซิร์ฟเวอร์จะ:
- ส่งข้อความเข้ากลุ่มเมื่อเลยเวลายา 60 นาทีแล้วยังไม่ติ๊ก (ไม่เกิน `MAX_ALERTS` ครั้งต่อวัน)
- ส่ง **การ์ดฉลอง** (LINE Flex) เข้ากลุ่มเองเมื่อติ๊กยาครบทุกมื้อของวัน วันละครั้งต่อคน: ทักทายตามสีวัน ชื่อ เวลามื้อที่กินแล้ว จำนวนวันที่กินครบติดต่อกัน และคำอวยพร (ไม่มีชื่อยาหรือขนาดยา) ส่งภายใน 15 นาทีหลังติ๊กครบ
- ส่งสรุปประจำวันตามเวลาที่ตั้งในแอป (ค่าเริ่ม 20:00 เวลาไทย) วันที่ทุกคนได้การ์ดฉลองแล้วจะไม่ส่งสรุปซ้ำ
- ตอบเมื่อมีคนพิมพ์ `กินยายัง` (ข้อความตอบกลับไม่นับโควตา)

ไม่ส่งขนาดยา หมายเหตุ ค่าสุขภาพ หรือข้อมูลฉุกเฉิน ข้อมูลทั้งหมดยังอยู่ในมือถือ

คำสั่งในกลุ่ม: `ผูกแอป` · `กินยายัง` · `เลิกผูก`

**ตั้งค่าในแอป** (ยาของฉัน → แจ้ง LINE ครอบครัว หลังเชื่อมแล้ว): เปิด/ปิด แจ้งเมื่อลืมกินยา · การ์ดฉลอง · สรุปประจำวัน และเลือกเวลาสรุป ค่าจะส่งไปพร้อมข้อมูลยาครั้งถัดไป

## ตั้งค่า (ทำครั้งเดียว ~20 นาที)

### 1. LINE Official Account
1. ไปที่ https://manager.line.biz → สร้างบัญชี LINE Official Account (แพ็กเกจฟรี)
2. ในบัญชีนั้น: ตั้งค่า → Messaging API → เปิดใช้ Messaging API (สร้าง Provider ใหม่ได้)
3. ตั้งค่า → ตั้งค่าการตอบกลับ: **ปิด** ข้อความตอบกลับอัตโนมัติ และ **เปิด** Webhook
4. ตั้งค่า → ตั้งค่าบัญชี: **อนุญาต** ให้เข้าร่วมแชทกลุ่ม
5. ไปที่ https://developers.line.biz/console/ → เลือกช่อง (channel) ของบัญชีนี้
   - แท็บ Basic settings: คัดลอก **Channel secret**
   - แท็บ Messaging API: กด Issue **Channel access token** แล้วคัดลอก

### 2. Cloudflare Worker
1. สมัครฟรีที่ https://dash.cloudflare.com
2. Storage & Databases → KV → Create → ตั้งชื่อ `medrem`
3. Workers & Pages → Create → Start with Hello World → ตั้งชื่อ `medrem-line` → Deploy
4. Edit code → ลบโค้ดเดิม วางเนื้อหาทั้งหมดของ [`worker.js`](worker.js) → Deploy
5. Settings → Bindings → Add → KV namespace: Variable name `KV`, เลือก `medrem`
6. Settings → Variables and Secrets → Add
   - Secret `LINE_TOKEN` = Channel access token
   - Secret `LINE_SECRET` = Channel secret
   - Text `APP_URL` = `https://keng14.github.io/med-reminder/`
   - (ไม่บังคับ) Text `SUMMARY_HOUR` = `20` (ใช้เมื่อแอปยังไม่ได้ตั้งเวลา), `MAX_ALERTS` = `2`
7. Settings → Trigger Events → Add → Cron: `*/15 * * * *`
8. จดที่อยู่ Worker เช่น `https://medrem-line.<ชื่อคุณ>.workers.dev`

### 3. เชื่อม LINE กับ Worker
1. developers.line.biz → แท็บ Messaging API → Webhook URL = `https://medrem-line.<ชื่อคุณ>.workers.dev/webhook` → Verify → เปิด Use webhook
2. สแกน QR ของบัญชีเพื่อเพิ่มเพื่อน แล้วเชิญบัญชีเข้ากลุ่มครอบครัว
3. ในกลุ่มพิมพ์ `ผูกแอป` → บอทส่งลิงก์ (ใช้ได้ 10 นาที)
4. บนมือถือคนที่กินยา: เปิดแอป → ยาของฉัน → แจ้ง LINE ครอบครัว → วางลิงก์ → เชื่อม
5. ในกลุ่มพิมพ์ `กินยายัง` เพื่อทดสอบ

## โควตาข้อความ
แพ็กเกจฟรีในไทย 300 ข้อความ/เดือน นับตามจำนวนผู้รับ ข้อความเข้ากลุ่ม 4 คน = 4 ข้อความ
กลุ่ม 4 คน: การ์ดฉลองหรือสรุป วันละ 1 ข้อความ ≈ 120/เดือน (วันที่กินครบได้การ์ดแทนสรุป) เหลือไว้สำหรับแจ้งเตือนลืมกินยา
ถ้ากลุ่มใหญ่หรือดูแลหลายคน ให้ปิดบางอย่างในแอป หรือตั้ง `MAX_ALERTS` = `1` หรือ `0`
ข้อความตอบกลับ (`กินยายัง`) ไม่นับโควตา (ตั้งแต่ ก.พ. 2027 ฟรี 25,000/เดือน)

## Dev
- Optional CLI deploy: edit the KV id in `wrangler.toml`, then `npx wrangler deploy` and `npx wrangler secret put LINE_TOKEN` / `LINE_SECRET`.
- Self-check: `node line-bot/test.mjs`
- KV keys: `pair:<code>` (10 min) → group id; `dev:<token>` → `{g, at, days, set, st}` (settings, streak per person); `sent:<group>:<date>` → `{sum, n, k[], c[]}` alerts and celebration cards sent that day. Writes: 1 per sync + at most a few per group per day, well under 1,000/day.

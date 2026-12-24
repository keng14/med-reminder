# กล่องยาอัจฉริยะ · Smart pill box

แอปเตือนกินยา ↔ Firebase Realtime Database ↔ กล่องยา ESP32 4 ช่อง (จำลองใน Wokwi ได้)

- แต่ละกล่องใส่ยา 1 ตัว เมื่อถึงเวลายา แอปตั้ง `pill_box/box_N/alert` เป็น `true` ไฟกล่องนั้นกะพริบ หลายกล่องติดพร้อมกันได้
- กดปุ่มเขียวครั้งเดียว กล่องตั้งทุกช่องที่กำลังเตือนเป็น `false` แล้วแอปติ๊กว่ากินแล้วและลดจำนวนยาให้
- ติ๊กในแอปเองก็ได้ ไฟที่กล่องจะดับตาม
- ส่งขึ้น Firebase เฉพาะ `true`/`false` ของ 4 กล่อง ไม่มีชื่อยา ชื่อคน หรือเวลา

## 1. Firebase (ทำครั้งเดียว)
1. https://console.firebase.google.com → สร้างโปรเจกต์
2. **Realtime Database** → Create database → เลือก Singapore → Locked mode
3. **Authentication** → Sign-in method → เปิด **Email/Password**
4. Authentication → Users → **Add user** สร้างบัญชีสำหรับกล่องยาโดยเฉพาะ ใช้รหัสผ่านที่ไม่ซ้ำกับที่อื่น แล้วคัดลอก **User UID**
5. Realtime Database → **Rules** → วางแล้วแทน `UID_ของกล่องยา` → Publish

```json
{
  "rules": {
    "pill_box": {
      ".read": "auth != null && auth.uid === 'UID_ของกล่องยา'",
      ".write": "auth != null && auth.uid === 'UID_ของกล่องยา'"
    }
  }
}
```

6. Project settings → Your apps → เพิ่มแอปแบบ Web → คัดลอก `firebaseConfig` ถ้าในนั้นไม่มี `databaseURL` ให้คัดลอกจากหน้า Realtime Database มาเพิ่มเป็น `databaseURL: "https://…"`

## 2. กล่องยา (Wokwi หรือ ESP32 จริง)
1. วาง [`sketch.ino`](sketch.ino) แทนโค้ดเดิม สายไฟและ `diagram.json` ใช้ของเดิม (ไฟ 25 26 27 32, เสียง 12, ปุ่ม 14, จอ I2C 0x27) ไลบรารีเพิ่มแค่ `LiquidCrystal I2C`
2. แก้ `DB_URL`, `API_KEY` และ `TZ_HOURS` (ไทย 7)
3. กดเริ่ม แล้วพิมพ์อีเมลและรหัสผ่านบัญชีกล่องยาใน Serial Monitor

**อย่าใส่รหัสผ่านในโค้ดของโปรเจกต์ Wokwi ที่เป็นสาธารณะ** ใครมีลิงก์ก็อ่านได้ ถ้าเป็น ESP32 จริงที่บ้าน ใส่ใน `email` และ `password` ได้เลย จะได้ไม่ต้องพิมพ์ทุกครั้งที่เปิด

## 3. แอป
ยาของฉัน → **กล่องยาอัจฉริยะ** → วาง `firebaseConfig` ทั้งก้อน ใส่อีเมลและรหัสผ่านบัญชีกล่องยา → เชื่อม → เลือกยาให้แต่ละกล่อง → กด **ทดสอบไฟ**

การทดสอบไฟไม่บันทึกการกินยา และดับเองใน 1 นาที แอปเก็บโทเคนไว้ในเครื่อง ไม่เก็บรหัสผ่าน และไม่รวมในไฟล์สำรอง

## ข้อจำกัด
- **ต้องเปิดแอปไว้ไฟจึงจะติด** เพราะแอปเป็นคนสั่ง กล่องไม่รู้ตารางยาเอง
- ถ้ากดปุ่มตอนแอปปิดอยู่ แอปจะบันทึกให้ตอนเปิดครั้งถัดไป แต่เวลาที่บันทึกคือเวลาที่เปิดแอป ไม่ใช่เวลาที่กดปุ่ม
- ปุ่มเดียวยืนยันทุกกล่องที่กำลังเตือน กล่องไม่รู้ว่าหยิบยาออกจริงหรือไม่
- 1 กล่องยาต่อ 1 โปรไฟล์ (โปรไฟล์ที่เปิดอยู่ตอนกดเชื่อม) และควรเชื่อมจากมือถือเครื่องเดียว

## Dev
App side: the `smart pill box` block in `index.html`, plain REST + EventSource, no Firebase SDK. If you write your own firmware: only write `alert: false` when the button is pressed, never at boot, because the app reads `true → false` as "taken".

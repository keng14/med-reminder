# เตือนกินยา · Pill reminder

Thai/English medication reminder PWA for mobile. Works offline, installs to the home screen, with a Today screen that mirrors the 4-slot pill box, and a daily LINE summary for family.

เว็บแอปเตือนกินยา ใช้ออฟไลน์ได้ ติดตั้งบนมือถือได้

## Install / ติดตั้ง
- Android (Chrome): open the site → ⋮ → **Install app** / ติดตั้งแอป
- iPhone (Safari): open the site → Share → **Add to Home Screen** / เพิ่มไปยังหน้าจอโฮม

## Notes
- Data stays on the device (localStorage). Nothing is sent to a server unless you pair the optional LINE bot or smart pill box.
- The Today box is a 3D model (`box3d.js`, drawn with the bundled `three.module.min.js`, r170). Swipe it sideways to look around. The page's real buttons lie invisibly over it, so taps and screen readers don't depend on it; without WebGL, with large text on, or if it fails to load, the plain CSS box is used.
- Several people (profiles) on one phone: each has their own medicines, history, medals and report; alerts cover everyone and say whose medicine it is.
- Alerts (sound, vibration, notification) work while the app is open, and repeat after 15 and 30 minutes if a dose is not ticked. For reminders when it is closed, use **Add to phone calendar (.ics)**.
- Schedules: every day, every other day, chosen weekdays, and an optional last day for short courses. As-needed medicines log each dose and warn when taken too soon or too often.
- Refill warning when a medicine has under 7 days left, with a LINE message asking family to buy more.
- Day strip on Today: shows 3 days back and 3 days ahead. Other days are look-only, so a stray tap can't change past records or the pill count.
- Voice commands (Today → สั่งด้วยเสียง): "กินยาแล้ว", "มื้อต่อไปกินอะไร", "วันนี้กินครบหรือยัง", "เปิดการ์ดฉุกเฉิน". Doses are saved only after a tap on the confirm button. The same commands work by tapping, typing or keyboard dictation, which is the fallback on iPhone, where web speech recognition can go silent on iOS 27 ([WebKit 321436](https://bugs.webkit.org/show_bug.cgi?id=321436)). The phone or browser may send audio to its maker for transcription; the app stores none.
- Health tab: blood pressure, blood sugar and weight with a 30-day chart next to doses taken; doctor appointments with reminders the day before and 2 hours before (and a calendar file); an emergency card with allergies, current medicines and one-tap call buttons.
- Backup/restore is a JSON file (My meds → Backup & move data). The doctor report is a PNG (History → Report for your doctor).
- After changing files, bump `VERSION` in `sw.js` so installed apps pick up the update.
- Optional family LINE bot (alerts when a dose is not ticked, evening summary, "กินยายัง" replies): see [line-bot/](line-bot/README.md). When paired, the app sends only names, medicine names, times and ticks for today and the next 2 days.
- Optional 4-box smart pill box (ESP32, or simulated in Wokwi) through Firebase: a due medicine lights its box, and the button on the box ticks the dose. See [pill-box/](pill-box/README.md). Only the on/off state of each box is sent.

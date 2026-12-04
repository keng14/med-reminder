# เตือนกินยา · Pill reminder

Thai/English medication reminder PWA for mobile. Works offline, installs to the home screen, with a 3D pill box and a daily LINE summary for family.

เว็บแอปเตือนกินยา ใช้ออฟไลน์ได้ ติดตั้งบนมือถือได้

## Install / ติดตั้ง
- Android (Chrome): open the site → ⋮ → **Install app** / ติดตั้งแอป
- iPhone (Safari): open the site → Share → **Add to Home Screen** / เพิ่มไปยังหน้าจอโฮม

## Notes
- Data stays on the device (localStorage). Nothing is sent to a server.
- Alerts (sound, vibration, notification) work while the app is open, and repeat after 15 and 30 minutes if a dose is not ticked. For reminders when it is closed, use **Add to phone calendar (.ics)**.
- Backup/restore is a JSON file (My meds → Backup & move data). The doctor report is a PNG (History → Report for your doctor).
- After changing files, bump `VERSION` in `sw.js` so installed apps pick up the update.

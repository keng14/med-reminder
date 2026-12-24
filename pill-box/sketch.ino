// กล่องยาอัจฉริยะ 4 ช่อง: ไฟแต่ละช่องทำงานตาม pill_box/box_N/alert ใน Firebase ที่แอปเตือนกินยาเป็นคนสั่ง
// ปุ่มเขียวปุ่มเดียวยืนยันทุกช่องที่กำลังเตือน แล้วแอปจะติ๊กว่ากินแล้วให้
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <time.h>
#include <esp_sntp.h>

// ---------- ค่าที่ต้องใส่ ----------
const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASS = "";
const int TZ_HOURS = 7; // เขตเวลา: ไทย 7, สิงคโปร์/มาเลเซีย 8
const char* DB_URL  = "https://YOUR_PROJECT_ID-default-rtdb.asia-southeast1.firebasedatabase.app"; // ไม่มี / ท้าย
const char* API_KEY = "YOUR_FIREBASE_WEB_API_KEY";
// โปรเจกต์ Wokwi ที่เป็นสาธารณะ ใครก็เปิดอ่านโค้ดได้ จึงเว้น 2 บรรทัดนี้ว่างไว้ แล้วพิมพ์ใน Serial Monitor ตอนเริ่มแทน
String email = "";
String password = "";

const int LED_PINS[4] = {25, 26, 27, 32}; // 1:แดง, 2:เขียว, 3:น้ำเงิน, 4:เหลือง
const int BUZZER_PIN = 12;
const int BUTTON_PIN = 14;
const unsigned long POLL_MS = 2000;

// Google Trust Services Root R1 + R4
const char* ROOT_CA = R"PEM(
-----BEGIN CERTIFICATE-----
MIIFVzCCAz+gAwIBAgINAgPlk28xsBNJiGuiFzANBgkqhkiG9w0BAQwFADBHMQsw
CQYDVQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2VzIExMQzEU
MBIGA1UEAxMLR1RTIFJvb3QgUjEwHhcNMTYwNjIyMDAwMDAwWhcNMzYwNjIyMDAw
MDAwWjBHMQswCQYDVQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZp
Y2VzIExMQzEUMBIGA1UEAxMLR1RTIFJvb3QgUjEwggIiMA0GCSqGSIb3DQEBAQUA
A4ICDwAwggIKAoICAQC2EQKLHuOhd5s73L+UPreVp0A8of2C+X0yBoJx9vaMf/vo
27xqLpeXo4xL+Sv2sfnOhB2x+cWX3u+58qPpvBKJXqeqUqv4IyfLpLGcY9vXmX7w
Cl7raKb0xlpHDU0QM+NOsROjyBhsS+z8CZDfnWQpJSMHobTSPS5g4M/SCYe7zUjw
TcLCeoiKu7rPWRnWr4+wB7CeMfGCwcDfLqZtbBkOtdh+JhpFAz2weaSUKK0Pfybl
qAj+lug8aJRT7oM6iCsVlgmy4HqMLnXWnOunVmSPlk9orj2XwoSPwLxAwAtcvfaH
szVsrBhQf4TgTM2S0yDpM7xSma8ytSmzJSq0SPly4cpk9+aCEI3oncKKiPo4Zor8
Y/kB+Xj9e1x3+naH+uzfsQ55lVe0vSbv1gHR6xYKu44LtcXFilWr06zqkUspzBmk
MiVOKvFlRNACzqrOSbTqn3yDsEB750Orp2yjj32JgfpMpf/VjsPOS+C12LOORc92
wO1AK/1TD7Cn1TsNsYqiA94xrcx36m97PtbfkSIS5r762DL8EGMUUXLeXdYWk70p
aDPvOmbsB4om3xPXV2V4J95eSRQAogB/mqghtqmxlbCluQ0WEdrHbEg8QOB+DVrN
VjzRlwW5y0vtOUucxD/SVRNuJLDWcfr0wbrM7Rv1/oFB2ACYPTrIrnqYNxgFlQID
AQABo0IwQDAOBgNVHQ8BAf8EBAMCAYYwDwYDVR0TAQH/BAUwAwEB/zAdBgNVHQ4E
FgQU5K8rJnEaK0gnhS9SZizv8IkTcT4wDQYJKoZIhvcNAQEMBQADggIBAJ+qQibb
C5u+/x6Wki4+omVKapi6Ist9wTrYggoGxval3sBOh2Z5ofmmWJyq+bXmYOfg6LEe
QkEzCzc9zolwFcq1JKjPa7XSQCGYzyI0zzvFIoTgxQ6KfF2I5DUkzps+GlQebtuy
h6f88/qBVRRiClmpIgUxPoLW7ttXNLwzldMXG+gnoot7TiYaelpkttGsN/H9oPM4
7HLwEXWdyzRSjeZ2axfG34arJ45JK3VmgRAhpuo+9K4l/3wV3s6MJT/KYnAK9y8J
ZgfIPxz88NtFMN9iiMG1D53Dn0reWVlHxYciNuaCp+0KueIHoI17eko8cdLiA6Ef
MgfdG+RCzgwARWGAtQsgWSl4vflVy2PFPEz0tv/bal8xa5meLMFrUKTX5hgUvYU/
Z6tGn6D/Qqc6f1zLXbBwHSs09dR2CQzreExZBfMzQsNhFRAbd03OIozUhfJFfbdT
6u9AWpQKXCBfTkBdYiJ23//OYb2MI3jSNwLgjt7RETeJ9r/tSQdirpLsQBqvFAnZ
0E6yove+7u7Y/9waLd64NnHi/Hm3lCXRSHNboTXns5lndcEZOitHTtNCjv0xyBZm
2tIMPNuzjsmhDYAPexZ3FL//2wmUspO8IFgV6dtxQ/PeEMMA3KgqlbbC1j+Qa3bb
bP6MvPJwNQzcmRk13NfIRmPVNnGuV/u3gm3c
-----END CERTIFICATE-----
-----BEGIN CERTIFICATE-----
MIICCTCCAY6gAwIBAgINAgPlwGjvYxqccpBQUjAKBggqhkjOPQQDAzBHMQswCQYD
VQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2VzIExMQzEUMBIG
A1UEAxMLR1RTIFJvb3QgUjQwHhcNMTYwNjIyMDAwMDAwWhcNMzYwNjIyMDAwMDAw
WjBHMQswCQYDVQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2Vz
IExMQzEUMBIGA1UEAxMLR1RTIFJvb3QgUjQwdjAQBgcqhkjOPQIBBgUrgQQAIgNi
AATzdHOnaItgrkO4NcWBMHtLSZ37wWHO5t5GvWvVYRg1rkDdc/eJkTBa6zzuhXyi
QHY7qca4R9gq55KRanPpsXI5nymfopjTX15YhmUPoYRlBtHci8nHc8iMai/lxKvR
HYqjQjBAMA4GA1UdDwEB/wQEAwIBhjAPBgNVHRMBAf8EBTADAQH/MB0GA1UdDgQW
BBSATNbrdP9JNqPV2Py1PsVq8JQdjDAKBggqhkjOPQQDAwNpADBmAjEA6ED/g94D
9J+uHXqnLrmvT/aDHQ4thQEd0dlq7A/Cr8deVl5c1RxYIigL9zC2L7F8AjEA8GE8
p/SgguMh1YQdc4acLa/KNJvxn7kjNuK8YAOdgLOaVsjh4rsUecrNIdSUtUlD
-----END CERTIFICATE-----
)PEM";

LiquidCrystal_I2C lcd(0x27, 16, 2);
WiFiClientSecure tls;
HTTPClient http;

bool boxAlert[4] = {false, false, false, false};
String idToken = "";
unsigned long tokenAt = 0, badLoginAt = 0, lastPoll = 0, blinkTimer = 0, takenAt = 0;
bool ledState = false, online = false;
String line1 = "", line2 = "";
volatile bool pressed = false; // interrupt: a short press is not lost while a request is running

void IRAM_ATTR onButton() { pressed = true; }

bool anyAlert() { return boxAlert[0] || boxAlert[1] || boxAlert[2] || boxAlert[3]; }

void show(String a, String b) {
  if (a == line1 && b == line2) return;
  line1 = a; line2 = b;
  lcd.clear();
  lcd.setCursor(0, 0); lcd.print(a);
  lcd.setCursor(0, 1); lcd.print(b);
}

String ask(const char* label) {
  Serial.println(label);
  String s = "";
  while (true) {
    while (Serial.available()) {
      char c = Serial.read();
      if (c == '\n' || c == '\r') { if (s.length()) return s; }
      else s += c;
    }
    delay(20);
  }
}

String quoted(String s) { // JSON string
  s.replace("\\", "\\\\"); s.replace("\"", "\\\"");
  return "\"" + s + "\"";
}

int request(const char* method, String url, String body, String& out) {
  http.begin(tls, url);
  http.addHeader("Content-Type", "application/json");
  int code = http.sendRequest(method, body);
  out = code > 0 ? http.getString() : "";
  http.end();
  return code;
}

bool signIn() {
  if (idToken.length() && millis() - tokenAt < 50UL * 60000UL) return true; // tokens last 1 hour
  if (badLoginAt && millis() - badLoginAt < 30000) return false; // do not hammer Firebase with a wrong password
  badLoginAt = 0;
  String out;
  int code = request("POST", String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") + API_KEY,
    "{\"email\":" + quoted(email) + ",\"password\":" + quoted(password) + ",\"returnSecureToken\":true}", out);
  int k = out.indexOf("\"idToken\"");
  if (code != 200 || k < 0) { 
    int m = out.indexOf("\"message\""), e = out.indexOf('\n', m);
    Serial.printf("Sign-in failed: %d %s\n", code, m < 0 ? "no connection, retrying" : out.substring(m, e).c_str());
    if (code == 400) { badLoginAt = millis(); Serial.println("Check API_KEY and Email/Password sign-in. Restart to type the account again."); }
    idToken = "";
    return false;
  }
  int a = out.indexOf('"', out.indexOf(':', k)) + 1;
  idToken = out.substring(a, out.indexOf('"', a));
  tokenAt = millis();
  return true;
}

int db(const char* method, String body, String& out) {
  if (!signIn()) return -1;
  int code = request(method, String(DB_URL) + "/pill_box.json?auth=" + idToken, body, out);
  if (code != 200) { Serial.printf("Database %s: %d\n", method, code); if (code == 401) idToken = ""; }
  return code;
}

void readBoxes() {
  String out;
  online = db("GET", "", out) == 200;
  if (!online) return; // keep the last known lights
  for (int i = 0; i < 4; i++) {
    int a = out.indexOf("\"box_" + String(i + 1) + "\"");
    boxAlert[i] = a >= 0 && out.substring(a, out.indexOf('}', a)).indexOf("\"alert\":true") >= 0;
  }
}

// one press confirms every box that is alerting; the lights go off only when the database has accepted it
void confirmBoxes() {
  String body = "", out;
  for (int i = 0; i < 4; i++)
    if (boxAlert[i]) body += String(body.length() ? "," : "") + "\"box_" + String(i + 1) + "/alert\":false";
  noTone(BUZZER_PIN);
  show("Saving...", "");
  if (db("PATCH", "{" + body + "}", out) != 200) { show("Not saved", "Press again"); delay(1500); return; }
  for (int i = 0; i < 4; i++) { boxAlert[i] = false; digitalWrite(LED_PINS[i], LOW); }
  takenAt = millis();
}

void updateLcd() {
  char clk[6] = "--:--";
  const char* meal = "";
  struct tm t;
  if (getLocalTime(&t, 0)) {
    strftime(clk, sizeof clk, "%H:%M", &t);
    meal = t.tm_hour < 11 ? " MORNING" : t.tm_hour < 15 ? " NOON" : t.tm_hour < 19 ? " EVENING" : " NIGHT";
  }
  if (anyAlert()) {
    String boxes = "";
    for (int i = 0; i < 4; i++) if (boxAlert[i]) boxes += " " + String(i + 1);
    show(String(clk) + meal, "TAKE BOX" + boxes); // 8 + 8 characters fits all four boxes
  } else if (takenAt && millis() - takenAt < 3000) show("Taken!", "Thank you");
  else show(String(clk) + meal, online ? "Pill box ready" : badLoginAt ? "Login failed" : "No connection");
}

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 4; i++) { pinMode(LED_PINS[i], OUTPUT); digitalWrite(LED_PINS[i], LOW); }
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(BUTTON_PIN), onButton, FALLING);
  lcd.init();
  lcd.backlight();
  show("Smart Pill Box", "Connecting WiFi");
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(200);
  sntp_set_sync_interval(60000); // Wokwi runs slower than real time when busy, so correct the clock every minute
  configTime(TZ_HOURS * 3600, 0, "pool.ntp.org");
  tls.setCACert(ROOT_CA);
  if (!email.length()) { show("Type email", "in Serial Mon."); email = ask("Pill box email:"); }
  if (!password.length()) { show("Type password", "in Serial Mon."); password = ask("Password:"); }
  pressed = false;
}

void loop() {
  if (lastPoll == 0 || millis() - lastPoll > POLL_MS) { readBoxes(); lastPoll = millis(); }
  if (pressed) {
    if (anyAlert()) confirmBoxes();
    pressed = false;
  }
  updateLcd();
  if (millis() - blinkTimer > 300) {
    blinkTimer = millis();
    ledState = !ledState;
    for (int i = 0; i < 4; i++) digitalWrite(LED_PINS[i], boxAlert[i] && ledState ? HIGH : LOW);
    if (anyAlert() && ledState) tone(BUZZER_PIN, 1000, 150);
  }
  delay(10);
}

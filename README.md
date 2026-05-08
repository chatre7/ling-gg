# LINE Group Message Logger

ระบบเก็บข้อความจาก LINE group ผ่าน LINE Official Account bot สำหรับ audit log, export JSON และสรุปด้วย AI ภายในทีม

## ความสามารถหลัก

- เก็บข้อความ LINE group ประเภท text, image, video, audio, file, sticker และ location
- เก็บ reply/quote context ไว้ใน metadata เพื่อให้ export และ AI เข้าใจบริบทการตอบกลับ
- ดาวน์โหลด media/sticker ลง local storage เมื่อทำได้ ไม่พึ่ง CDN อย่างเดียว
- Web dashboard สำหรับกรองข้อความตามกลุ่ม วันที่ และประเภทข้อความ
- Preview รูปภาพ/sticker และเปิดไฟล์ media จากหน้าเว็บ
- Export JSON แบบปัจจุบันหรือรายวัน สำหรับใช้กับ local AI tooling เช่น Gemini CLI
- ปุ่ม `AI Summary` ซ่อนกล่องสรุปไว้ตอนเปิดหน้า กดแล้วค่อยแสดง
- Summary presets: Daily Standup, Weekly Status, Action Items, Decision Log, Incident / Debug Log และ Custom prompt
- ประวัติ Summary แสดง manual/scheduled, preset, message count และ preview แบบไม่ทะลุกรอบ
- Scheduled daily summary ผ่าน env `DAILY_SUMMARY_*`
- Dashboard/API/files ถูกป้องกันด้วย nginx Basic Auth
- `/webhook` เปิด public สำหรับ LINE แต่ยังตรวจ `X-Line-Signature` ใน app
- MongoDB เปิด auth และ Docker logs มี rotation

## Requirements

- Docker + Docker Compose
- LINE Official Account พร้อม Messaging API
- Gemini CLI credential บน host ที่ mount ได้จาก `/home/mike/.gemini` ถ้าต้องใช้ AI Summary
- Cloudflare quick tunnel ใช้ผ่าน container `cloudflared` ไม่ต้องใช้ token สำหรับโหมดปัจจุบัน

ใน WSL ถ้าเจอ permission denied กับ Docker socket ให้ใช้ `sg docker -c '...'` เช่น:

```bash
sg docker -c 'docker compose ps'
```

## การตั้งค่า `.env`

สร้างไฟล์ `.env` จากตัวอย่าง แล้วแก้ค่า secret จริงเอง

```bash
cp .env.example .env
```

ค่าที่ใช้จริงใน stack ปัจจุบัน:

```env
LINE_CHANNEL_SECRET=<จาก LINE Developers Console>
LINE_CHANNEL_ACCESS_TOKEN=<จาก LINE Developers Console>

MONGODB_URI=mongodb://line_logger_app:<password>@mongo:27017/line-logger?authSource=line-logger
MONGODB_TEST_URI=mongodb://localhost:27018/line-logger-test
UPLOAD_DIR=./uploads
PORT=3000

BASIC_AUTH_USER=admin
BASIC_AUTH_PASSWORD=<รหัสผ่านสำหรับ dashboard>

MONGO_ROOT_USER=root
MONGO_ROOT_PASSWORD=<root password>
MONGO_APP_USER=line_logger_app
MONGO_APP_PASSWORD=<app password>

DAILY_SUMMARY_ENABLED=true
DAILY_SUMMARY_TIME=09:30
DAILY_SUMMARY_PRESET=standup
# DAILY_SUMMARY_PROMPT=<optional custom prompt>
```

หมายเหตุ:

- อย่า commit `.env`
- ถ้าเป็น volume MongoDB เดิม ต้องสร้าง user ให้ตรงกับ `MONGODB_URI` ก่อนเปิด `mongod --auth`
- `TUNNEL_TOKEN` ไม่จำเป็นสำหรับ quick tunnel config ปัจจุบัน

## Run / Deploy

Build และ start stack:

```bash
sg docker -c 'docker compose up -d --build'
```

หรือถ้าเพิ่งแก้ frontend/app:

```bash
sg docker -c 'docker compose build app'
sg docker -c 'docker compose up -d --force-recreate app nginx'
```

ดูสถานะ:

```bash
sg docker -c 'docker compose ps'
```

บริการหลัก:

- `app` Express.js ภายใน network ที่ port 3000 ไม่ publish ตรงออก host
- `nginx` reverse proxy ที่ `http://localhost/` พร้อม Basic Auth
- `mongo` MongoDB 7 พร้อม auth
- `cloudflared` quick tunnel ไปที่ `http://nginx:80`

## การใช้งาน Dashboard

เปิด:

```text
http://localhost/
```

ใส่ Basic Auth ตาม `BASIC_AUTH_USER` / `BASIC_AUTH_PASSWORD`

หน้าเว็บทำงานหลัก ๆ ดังนี้:

- เลือกกลุ่ม วันที่ และประเภทข้อความ แล้วกด `กรองข้อความ`
- กด `ส่งออก JSON` เพื่อ export ข้อมูลที่โหลดอยู่ในหน้า
- กด `ส่งออกรายวัน` เพื่อ download JSON ผ่าน `/api/export` ตามวันที่ที่เลือก
- กด `AI Summary` เพื่อเปิดกล่องสรุปด้วย AI
- ในกล่อง AI Summary เลือก preset แล้วกด `สร้างสรุปด้วย AI`
- ถ้าต้องเลือกช่วงวันที่หรือแก้ prompt ให้เปิด `ตัวเลือกเพิ่มเติม`
- กดรายการใน `ประวัติ Summary` เพื่อเปิด summary เก่า
- ปุ่ม `ลบตาม Filter` ต้องเลือก filter อย่างน้อย 1 อย่าง และต้องพิมพ์ `ลบ` ใน modal ยืนยัน

ถ้าหน้าเว็บไม่เปลี่ยนหลัง deploy ให้กด `Ctrl + F5`

## ตั้ง Webhook ใน LINE

ดู public URL จาก cloudflared:

```bash
sg docker -c 'docker compose logs --tail=160 cloudflared'
```

หา URL รูปแบบ:

```text
https://xxxx.trycloudflare.com
```

ตั้ง Webhook URL ใน LINE Developers Console เป็น:

```text
https://xxxx.trycloudflare.com/webhook
```

จากนั้นเปิด `Use webhook`

หมายเหตุ:

- `GET /webhook` อาจตอบ 401 ได้ตามปกติ เพราะ webhook ต้องมี LINE signature
- Dashboard/API/files ที่ public tunnel จะยังติด Basic Auth
- Quick tunnel URL อาจเปลี่ยนเมื่อ recreate `cloudflared`

## Architecture

```text
LINE Platform
  -> Cloudflare quick tunnel
  -> nginx :80
       ├─ /webhook  public, app validates X-Line-Signature
       └─ /, /api/*, /api/files/*  Basic Auth
  -> Express app :3000
       ├─ POST   /webhook
       ├─ GET    /api/messages
       ├─ GET    /api/export
       ├─ POST   /api/summary
       ├─ GET    /api/summaries
       ├─ DELETE /api/messages
       ├─ GET    /api/groups
       └─ GET    /api/files/:messageId

Storage:
  MongoDB      ข้อความ, metadata, summary history
  uploads      media/sticker/file ที่โหลดจาก LINE
```

ใช้ Clean Architecture 4 ชั้น:

- `src/domain/` entity และ repository interface
- `src/application/` use cases เช่น save/get messages, scheduled summary
- `src/infrastructure/` MongoDB, LINE API client, local file storage, Gemini summarizer
- `src/presentation/` Express routes, LINE signature middleware, dashboard
- `index.js` composition root และ scheduler startup

## Media / Export

ไฟล์ media ถูกจัดเก็บใน Docker volume `uploads` ภายใน app และ path อ้างอิงถูกเก็บใน MongoDB

รูปแบบ path ใน app:

```text
uploads/{groupId}/{YYYY-MM-DD}/{messageId}.{ext}
```

นามสกุลหลัก:

| ประเภท | นามสกุล |
|---|---|
| image | .jpg |
| video | .mp4 |
| audio | .m4a |
| file | .bin หรือชื่อตาม metadata |
| sticker | .png เมื่อดาวน์โหลดได้ |

ถ้า download ล้มเหลว ระบบยังบันทึกข้อความไว้ โดย `filePath` อาจเป็น `null`

Export JSON จะเก็บ reply context ใน `metadata.quotedMessage` เมื่อ resolve ได้ เพื่อให้ AI ใช้วิเคราะห์บทสนทนาได้ดีขึ้น

## AI Summary

Dashboard เรียก:

```text
POST /api/summary?groupId=...&date=...&type=...
```

body ตัวอย่าง:

```json
{
  "preset": "standup",
  "prompt": "optional custom prompt"
}
```

response ตัวอย่าง:

```json
{
  "summary": "...markdown...",
  "messageCount": 42,
  "preset": "standup",
  "summaryId": "..."
}
```

Summary ที่สร้างจากหน้าเว็บจะถูกบันทึกเป็น `source=manual`

Scheduled daily summary จะถูกบันทึกเป็น `source=scheduled`

## API

| Method | Path | คำอธิบาย |
|---|---|---|
| `POST` | `/webhook` | รับ LINE events |
| `GET` | `/api/messages` | ดึงข้อความ รองรับ `groupId`, `date`, `startDate`, `endDate`, `type`, `limit`, `offset` |
| `GET` | `/api/export` | export JSON ตาม filter |
| `POST` | `/api/summary` | สร้าง summary ด้วย Gemini CLI ตาม filter/preset/prompt |
| `GET` | `/api/summaries` | ดูประวัติ summary รองรับ `groupId`, `source`, `preset`, `limit`, `offset` |
| `DELETE` | `/api/messages` | ลบข้อความตาม `groupId`, `date`, `type`; ห้ามลบแบบ empty filter |
| `GET` | `/api/groups` | รายชื่อ groups |
| `GET` | `/api/files/:messageId` | stream ไฟล์ media |

## Tests

```bash
npm test -- --runInBand
npm run test:unit
npm run test:e2e
```

สถานะล่าสุด: 55 tests / 10 suites ผ่าน

Integration test ที่ต้องการ MongoDB:

```bash
sg docker -c 'docker compose -f docker-compose.test.yml up -d'
npm run test:integration
```

## Useful Commands

```bash
# ดูสถานะ services
sg docker -c 'docker compose ps'

# ดู logs app
sg docker -c 'docker compose logs -f app'

# ดู logs nginx/cloudflared
sg docker -c 'docker compose logs -f nginx cloudflared'

# rebuild เฉพาะ app และ restart nginx
sg docker -c 'docker compose build app'
sg docker -c 'docker compose up -d --force-recreate app nginx'

# restart เฉพาะ app
sg docker -c 'docker compose restart app'

# หยุดทั้งหมด แต่เก็บ volume
sg docker -c 'docker compose down'

# หยุดและลบ volumes ข้อมูล MongoDB/uploads จะหาย
sg docker -c 'docker compose down -v'
```

## Smoke Test

```bash
# no auth ต้องได้ 401 จาก nginx
curl -sS -o /tmp/noauth -w '%{http_code}\n' http://localhost/

# auth ต้องได้ 200
set -a; . ./.env; set +a
curl -sS -u "$BASIC_AUTH_USER:$BASIC_AUTH_PASSWORD" -o /tmp/home.html -w '%{http_code}\n' http://localhost/

# เช็กว่า dashboard มีปุ่ม AI Summary และ panel ถูกซ่อนเริ่มต้น
python3 - <<'PY'
from pathlib import Path
html = Path('/tmp/home.html').read_text(errors='ignore')
print('AI button:', 'id="btnToggleSummary"' in html)
print('summary hidden:', '<div id="summaryPanel" class="summary-panel-hidden">' in html)
PY
```

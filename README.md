# LINE Group Message Logger

ระบบเก็บข้อความทุกประเภทจาก LINE group ผ่าน LINE Official Account bot สำหรับ audit log และวิเคราะห์ด้วย AI

## สิ่งที่ระบบทำได้

- เก็บข้อความทุกประเภท: text, image, video, audio, file, sticker, location
- ดาวน์โหลดและจัดเก็บไฟล์มีเดียลง local storage อัตโนมัติ
- Web dashboard กรองตาม group, วันที่, และประเภทข้อความ
- ดู preview รูปภาพในหน้าเว็บ และ export ข้อมูลเป็น JSON สำหรับ AI

## Requirements

- Docker + Docker Compose
- LINE Official Account (Messaging API)
- Cloudflare Tunnel token

## วิธีติดตั้ง

**1. Clone และติดตั้ง dependencies**

```bash
git clone <repo-url>
cd line-gg
npm install
```

**2. สร้างไฟล์ `.env`**

```bash
cp .env.example .env
```

แก้ไขค่าต่อไปนี้:

```env
LINE_CHANNEL_SECRET=<จาก LINE Developers Console>
LINE_CHANNEL_ACCESS_TOKEN=<จาก LINE Developers Console>
TUNNEL_TOKEN=<จาก Cloudflare Dashboard>
```

ค่าอื่นใช้ default ได้เลย

**3. รัน full stack**

```bash
docker compose up --build -d
```

จะเริ่ม 3 containers: `app` (port 3000), `mongo`, `cloudflared`

**4. หา public URL**

```bash
docker compose logs cloudflared
```

หา URL ในรูป `https://xxxx.trycloudflare.com`

**5. ตั้ง Webhook ใน LINE Developers Console**

- ไปที่ Messaging API → Webhook URL
- ใส่ `https://<tunnel-url>/webhook`
- กด **Verify** → ต้องได้ response `{"message":"ok"}`
- เปิด **Use webhook**

**6. เพิ่ม bot เข้า LINE group**

เมื่อส่งข้อความในกลุ่ม ระบบจะเก็บข้อมูลโดยอัตโนมัติ เปิด dashboard ที่ `http://localhost:3000`

## Architecture

```
LINE Platform → Cloudflare Tunnel → Express.js :3000
                                       ├── POST /webhook   รับ events จาก LINE
                                       ├── GET  /api/*     query ข้อมูล
                                       └── GET  /          web dashboard

Storage:
  MongoDB      ← ข้อความและ metadata ทั้งหมด
  ./uploads/   ← ไฟล์มีเดีย (image/video/audio/file)
```

ใช้ **Clean Architecture** 4 ชั้น: Domain → Application → Infrastructure → Presentation

- `src/domain/` — `Message` entity, `IMessageRepository` interface (ไม่มี framework dependency)
- `src/application/` — `SaveMessageUseCase`, `GetMessagesUseCase`
- `src/infrastructure/` — MongoDB, LINE API client, local file storage
- `src/presentation/` — Express routes, LINE signature middleware, web dashboard
- `index.js` — composition root เชื่อม dependencies ทั้งหมด

## Media Storage

ไฟล์มีเดียถูกจัดเก็บที่ `uploads/{groupId}/{YYYY-MM-DD}/{messageId}.{ext}`

| ประเภท | นามสกุล |
|--------|---------|
| image | .jpg |
| video | .mp4 |
| audio | .m4a |
| file | .bin |

หาก download ล้มเหลว ข้อมูลข้อความยังคงถูกบันทึกโดยมี `filePath: null`

## Tests

```bash
# Unit + E2E (ไม่ต้องการ external services)
npm test

# Unit tests เท่านั้น
npm run test:unit

# Integration tests (ต้องการ MongoDB)
docker compose -f docker-compose.test.yml up -d
npm run test:integration

# ทดสอบไฟล์เดียว
npx jest tests/unit/domain/Message.test.js --forceExit
```

**37 tests** ใน 6 suites ครอบคลุม domain entities, use cases, infrastructure, และ HTTP routes

## API

| Method | Path | คำอธิบาย |
|--------|------|----------|
| `POST` | `/webhook` | รับ events จาก LINE Platform |
| `GET` | `/api/messages` | ดึงข้อความ (`groupId`, `date`, `type`, `limit`, `offset`) |
| `GET` | `/api/groups` | รายชื่อ groups ทั้งหมด |
| `GET` | `/api/files/:messageId` | stream ไฟล์มีเดีย |

## Useful Commands

```bash
# ดู logs แบบ realtime
docker compose logs -f app

# หยุดทั้งหมด
docker compose down

# หยุดและลบ volumes (ข้อมูลหาย)
docker compose down -v

# restart เฉพาะ app
docker compose restart app
```

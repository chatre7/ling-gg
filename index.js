require('dotenv').config();
const connectDB = require('./src/infrastructure/database/connection');
const MongoMessageRepository = require('./src/infrastructure/database/mongodb/MongoMessageRepository');
const MongoSummaryRepository = require('./src/infrastructure/database/mongodb/MongoSummaryRepository');
const LineApiClient = require('./src/infrastructure/line/LineApiClient');
const LocalFileStorage = require('./src/infrastructure/storage/LocalFileStorage');
const SaveMessageUseCase = require('./src/application/usecases/SaveMessageUseCase');
const GetMessagesUseCase = require('./src/application/usecases/GetMessagesUseCase');
const ScheduledSummaryRunner = require('./src/application/usecases/ScheduledSummaryRunner');
const DailySummaryScheduler = require('./src/application/usecases/DailySummaryScheduler');
const GeminiChatSummarizer = require('./src/infrastructure/ai/GeminiChatSummarizer');
const createApp = require('./src/presentation/http/app');

async function main() {
  await connectDB(process.env.MONGODB_URI);
  const repo = new MongoMessageRepository();
  const summaryRepository = new MongoSummaryRepository();
  const lineApiClient = new LineApiClient(process.env.LINE_CHANNEL_ACCESS_TOKEN);
  const fileStorage = new LocalFileStorage(process.env.UPLOAD_DIR || './uploads');
  const saveUseCase = new SaveMessageUseCase(repo, lineApiClient, fileStorage);
  const getUseCase = new GetMessagesUseCase(repo);
  const chatSummarizer = new GeminiChatSummarizer();
  const app = createApp(saveUseCase, getUseCase, chatSummarizer, summaryRepository);
  const summaryRunner = new ScheduledSummaryRunner({ getMessagesUseCase: getUseCase, chatSummarizer, summaryRepository });
  const summaryScheduler = new DailySummaryScheduler({
    runner: summaryRunner,
    enabled: process.env.DAILY_SUMMARY_ENABLED,
    time: process.env.DAILY_SUMMARY_TIME || '09:30',
    preset: process.env.DAILY_SUMMARY_PRESET || 'standup',
    prompt: process.env.DAILY_SUMMARY_PROMPT || 'สรุป LINE chat สำหรับ daily standup เป็นภาษาไทยแบบ Markdown แยก Participants, Updates, Blockers, Action items และ Follow-up โดยใช้ข้อมูลจริงเท่านั้น',
  });
  summaryScheduler.start();
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log('Server listening on port ' + port));
}

main().catch(err => { console.error(err); process.exit(1); });

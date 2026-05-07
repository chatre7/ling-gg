require('dotenv').config();
const connectDB = require('./src/infrastructure/database/connection');
const MongoMessageRepository = require('./src/infrastructure/database/mongodb/MongoMessageRepository');
const LineApiClient = require('./src/infrastructure/line/LineApiClient');
const LocalFileStorage = require('./src/infrastructure/storage/LocalFileStorage');
const SaveMessageUseCase = require('./src/application/usecases/SaveMessageUseCase');
const GetMessagesUseCase = require('./src/application/usecases/GetMessagesUseCase');
const createApp = require('./src/presentation/http/app');

async function main() {
  await connectDB(process.env.MONGODB_URI);
  const repo = new MongoMessageRepository();
  const lineApiClient = new LineApiClient(process.env.LINE_CHANNEL_ACCESS_TOKEN);
  const fileStorage = new LocalFileStorage(process.env.UPLOAD_DIR || './uploads');
  const saveUseCase = new SaveMessageUseCase(repo, lineApiClient, fileStorage);
  const getUseCase = new GetMessagesUseCase(repo);
  const app = createApp(saveUseCase, getUseCase);
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log('Server listening on port ' + port));
}

main().catch(err => { console.error(err); process.exit(1); });

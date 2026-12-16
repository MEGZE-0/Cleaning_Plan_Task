import 'dotenv/config';
import { buildApp } from './app.js';
import { loadConfig } from './config/env.js';
import { startOverdueNotificationWorker } from './services/overdueNotifications.js';

const config = loadConfig();
const app = await buildApp({ config });
const stopOverdueWorker = config.overdueNotificationsEnabled ? startOverdueNotificationWorker(app, config) : undefined;
if (stopOverdueWorker) app.addHook('onClose', async () => { stopOverdueWorker(); });
try {
  await app.listen({ port: config.port, host: '0.0.0.0' });
} catch (error) {
  stopOverdueWorker?.();
  app.log.error(error);
  process.exitCode = 1;
}

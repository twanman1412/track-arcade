import 'reflect-metadata';
import 'dotenv/config';
import { Logger, LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { AppConfig, findLanAddress, loadConfig } from './config/app-config';

const LOG_LEVELS: LogLevel[] =
  process.env['LOG_LEVEL'] === 'debug'
    ? ['log', 'error', 'warn', 'debug', 'verbose']
    : ['log', 'error', 'warn'];

export async function createApp(config: AppConfig, logging = true): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config), {
    logger: logging ? LOG_LEVELS : false,
  });
  serveWebClient(app, config.webDist);
  return app;
}

/** Serves the built web client from the same origin as the API and sockets. */
function serveWebClient(app: NestExpressApplication, webDist: string): void {
  const indexHtml = join(webDist, 'index.html');
  if (!existsSync(indexHtml)) {
    Logger.warn(`No web build at ${webDist}; serving the API only.`, 'Bootstrap');
    return;
  }
  app.useStaticAssets(webDist, { index: false });
  // Client-side routes (/host, /join/ABCD, /callback) all load the single page app.
  app.use((req: { method: string; path: string }, res: { sendFile(path: string): void }, next: () => void) => {
    const isAppRoute =
      req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/socket.io');
    if (isAppRoute) res.sendFile(indexHtml);
    else next();
  });
}

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const app = await createApp(config);
  await app.listen(config.port, '0.0.0.0');

  const logger = new Logger('Bootstrap');
  if (config.publicUrl) {
    logger.log(`Track Arcade is running at ${config.publicUrl}`);
  } else {
    logger.log(`Host screen: http://127.0.0.1:${config.port}`);
    const lan = findLanAddress();
    if (lan) logger.log(`Phones join via http://${lan}:${config.port}`);
  }
  if (!config.spotifyClientId && !config.demoMode) {
    logger.warn('SPOTIFY_CLIENT_ID is not set: hosts cannot log in with Spotify.');
  }
  if (config.demoMode) logger.warn('DEMO_MODE is on: the built-in demo playlist is available.');
}

if (require.main === module) {
  void bootstrap();
}

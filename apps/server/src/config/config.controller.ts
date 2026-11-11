import { Controller, Get, Inject } from '@nestjs/common';
import { ClientConfig } from '@track-arcade/contracts';
import { APP_CONFIG, AppConfig, findLanAddress } from './app-config';

@Controller('api')
export class ConfigController {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Get('config')
  getConfig(): ClientConfig {
    return {
      spotifyClientId: this.config.spotifyClientId,
      publicUrl: this.config.publicUrl,
      lanAddress: findLanAddress(),
      demoMode: this.config.demoMode,
    };
  }
}

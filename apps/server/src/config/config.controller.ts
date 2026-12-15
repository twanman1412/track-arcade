import { Controller, Get, Inject } from '@nestjs/common';
import { ClientConfig } from '@track-arcade/contracts';
import { APP_CONFIG, AppConfig, joinAddress } from './app-config';

@Controller('api')
export class ConfigController {
    constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

    @Get('config')
    getConfig(): ClientConfig {
        return {
            spotifyClientId: this.config.spotifyClientId,
            publicUrl: joinAddress(this.config),
            demoMode: this.config.demoMode,
        };
    }
}

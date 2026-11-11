import { DynamicModule, Module } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from './config/app-config';
import { ConfigController } from './config/config.controller';
import { GameGateway } from './gateway/game.gateway';
import { RoomsService } from './rooms/rooms.service';
import { SpotifyService } from './spotify/spotify.service';

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      controllers: [ConfigController],
      providers: [
        { provide: APP_CONFIG, useValue: config },
        RoomsService,
        SpotifyService,
        GameGateway,
      ],
    };
  }
}

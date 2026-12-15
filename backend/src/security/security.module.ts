import { Global, Module } from '@nestjs/common';
import { SecureChannelService } from './secure-channel.service';
import { SecureChannelController } from './secure-channel.controller';
import { SecureEnvelopeMiddleware } from './secure-envelope.middleware';
import { InputSanitizationMiddleware } from './input-sanitization.middleware';

@Global()
@Module({
  controllers: [SecureChannelController],
  providers: [SecureChannelService, SecureEnvelopeMiddleware, InputSanitizationMiddleware],
  exports: [SecureChannelService, SecureEnvelopeMiddleware, InputSanitizationMiddleware],
})
export class SecurityModule {}

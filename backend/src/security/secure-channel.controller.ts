import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MinLength } from 'class-validator';
import { Public } from '../common/decorators/public.decorator';
import { SecureChannelService } from './secure-channel.service';

export class NegotiateSessionKeyDto {
  @IsString()
  @MinLength(32)
  clientPublicKey: string;

  @IsString()
  @MinLength(16)
  deviceNonce: string;

  @IsOptional()
  @IsString()
  keyId?: string;
}

@ApiTags('Security')
@Controller('security')
export class SecureChannelController {
  constructor(private readonly secureChannel: SecureChannelService) {}

  @Public()
  @Get('handshake')
  handshake() {
    return this.secureChannel.getHandshakeInfo();
  }

  @Public()
  @Post('session-key')
  negotiateKey(@Body() dto: NegotiateSessionKeyDto) {
    return this.secureChannel.negotiateSessionKey(dto.clientPublicKey, dto.deviceNonce, dto.keyId);
  }
}

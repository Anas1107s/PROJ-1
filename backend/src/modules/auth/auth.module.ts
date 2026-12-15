import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { resolveJwtAccessSecret } from '../../common/config/security-config.util';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { LocalStrategy } from './strategies/local.strategy';
import { User } from '../../database/entities/user.entity';
import { UserRole } from '../../database/entities/user-role.entity';
import { Session } from '../../database/entities/session.entity';
import { MfaCredential } from '../../database/entities/mfa-credential.entity';
import { PasswordResetToken } from '../../database/entities/password-reset-token.entity';
import { Institution } from '../../database/entities/institution.entity';
import { PlatformSetting } from '../../database/entities/platform-setting.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    ConfigModule,
    PassportModule,
    TypeOrmModule.forFeature([
      User,
      UserRole,
      Session,
      MfaCredential,
      PasswordResetToken,
      Institution,
      PlatformSetting,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: resolveJwtAccessSecret(config),
        signOptions: { expiresIn: config.get<string>('JWT_ACCESS_EXPIRY', '15m') as any },
      }),
    }),
    AuditModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, LocalStrategy],
  exports: [AuthService],
})
export class AuthModule {}

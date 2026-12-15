import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../../database/entities/user.entity';
import { UserRole } from '../../../database/entities/user-role.entity';
import { Session } from '../../../database/entities/session.entity';
import { AuthUser } from '../../../common/decorators/current-user.decorator';
import { resolveJwtAccessSecret } from '../../../common/config/security-config.util';

export interface JwtPayload {
  sub: string;
  email: string;
  institutionId: string;
  sessionId: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(UserRole)
    private readonly userRoleRepo: Repository<UserRole>,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: resolveJwtAccessSecret(configService),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthUser> {
    const session = await this.sessionRepo.findOne({
      where: { id: payload.sessionId, userId: payload.sub },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired or revoked');
    }

    const user = await this.userRepo.findOne({
      where: { id: payload.sub },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Account inactive or not found');
    }

    const roles = await this.userRoleRepo.find({
      where: { userId: user.id, institutionId: user.institutionId },
    });

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      institutionId: user.institutionId,
      roles: roles.map((r) => r.roleName),
      sessionId: session.id,
      isActive: user.isActive,
    };
  }
}

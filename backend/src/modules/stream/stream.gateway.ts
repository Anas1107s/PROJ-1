import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { resolveCorsOrigins } from '../../common/config/security-config.util';
import { Course } from '../../database/entities/course.entity';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { Session } from '../../database/entities/session.entity';

interface SocketUserPayload {
  sub: string;
  institutionId: string;
  sessionId?: string;
}

@WebSocketGateway({
  cors: {
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const allowed = resolveCorsOrigins();
      if (allowed === '*') {
        callback(null, true);
        return;
      }
      const allowedList = Array.isArray(allowed) ? allowed : [allowed];
      callback(null, allowedList.includes(origin));
    },
    credentials: true,
  },
  namespace: '/stream',
})
export class StreamGateway implements OnGatewayConnection {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(StreamGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Session) private readonly sessionRepo: Repository<Session>,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const authHeader = client.handshake.headers?.authorization;
      const bearer = typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7)
        : undefined;
      const token = (client.handshake.auth?.token as string | undefined) || bearer;
      if (!token) {
        client.disconnect(true);
        return;
      }
      const payload = this.jwtService.verify<SocketUserPayload>(token);
      if (payload.sessionId) {
        const session = await this.sessionRepo.findOne({
          where: { id: payload.sessionId, userId: payload.sub, revokedAt: IsNull() },
        });
        if (!session || session.expiresAt < new Date()) {
          client.disconnect(true);
          return;
        }
      }
      client.data.user = payload;
    } catch {
      client.disconnect(true);
    }
  }

  @SubscribeMessage('joinCourse')
  async handleJoinCourse(@MessageBody() data: { courseId: string }, @ConnectedSocket() client: Socket) {
    const user = client.data?.user as SocketUserPayload | undefined;
    if (!user) {
      throw new WsException('Unauthorized WebSocket connection');
    }
    if (!data?.courseId) return;

    const course = await this.courseRepo.findOne({
      where: { id: data.courseId, institutionId: user.institutionId },
    });
    if (!course) {
      throw new WsException('Forbidden: cross-institution or missing class');
    }
    const enrollment = await this.enrollmentRepo.findOne({
      where: { courseId: data.courseId, userId: user.sub },
    });
    if (!enrollment) {
      throw new WsException('Forbidden: not enrolled in this class');
    }

    client.join(`course:${data.courseId}`);
    this.logger.debug(`Authenticated user ${user.sub} joined course:${data.courseId}`);
  }

  @SubscribeMessage('leaveCourse')
  handleLeaveCourse(@MessageBody() data: { courseId: string }, @ConnectedSocket() client: Socket) {
    if (data?.courseId) {
      client.leave(`course:${data.courseId}`);
    }
  }

  emitCourseEvent(courseId: string, event: string, payload: any) {
    if (this.server) {
      this.server.to(`course:${courseId}`).emit(event, payload);
    }
  }
}

import {
  ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger
} from '@nestjs/common';
import { Request, Response } from 'express';

/**
 * Safe global exception filter: never leaks stack traces or internal DB details to clients.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'An internal error occurred';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      message = typeof res === 'string' ? res : (res as any).message || exception.message;
    } else if (exception instanceof Error) {
      const code = (exception as any)?.code;
      if (code === 8 || /RESOURCE_EXHAUSTED|Quota exceeded/i.test(exception.message)) {
        status = HttpStatus.SERVICE_UNAVAILABLE;
        message = 'Database quota exceeded (Cloud Firestore free tier limit reached). It resets daily at midnight Pacific Time, or upgrade Firebase to Blaze.';
      }
      this.logger.error(
        `Unhandled error on ${request.method} ${request.url}: ${exception.message}`,
        exception.stack,
      );
    }

    response.status(status).json({
      statusCode: status,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}

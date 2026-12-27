import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { logSecurityEvent } from './logger';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const requestId = (req.headers['x-request-id'] as string) || randomUUID();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Something went wrong. Please try again.';
    let details: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const obj = body as Record<string, unknown>;
        message =
          typeof obj.message === 'string'
            ? obj.message
            : Array.isArray(obj.message)
            ? obj.message.join(', ')
            : message;
        code = typeof obj.error === 'string' ? obj.error.toUpperCase().replace(/\s+/g, '_') : code;
        details = obj.details;
      }
      if (status === 401) code = 'UNAUTHENTICATED';
      if (status === 403) code = 'FORBIDDEN';
      if (status === 404) code = 'NOT_FOUND';
      if (status === 429) code = 'RATE_LIMITED';
      if (status === 409) code = 'CONFLICT';
    } else {
      logSecurityEvent('error', 'unhandled_exception', {
        requestId,
        path: req.path,
        method: req.method,
        errName: exception instanceof Error ? exception.name : 'UnknownError',
      });
    }

    res.setHeader('X-Request-Id', requestId);
    res.status(status).json({
      error: {
        code,
        message:
          status >= 500 && process.env.NODE_ENV === 'production'
            ? 'Something went wrong. Please try again.'
            : message,
        requestId,
        ...(details !== undefined ? { details } : {}),
      },
    });
  }
}

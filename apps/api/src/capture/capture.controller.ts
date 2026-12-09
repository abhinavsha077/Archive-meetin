import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Headers,
  UnauthorizedException,
} from '@nestjs/common';
import { CaptureService } from './capture.service';
import {
  CreateCaptureSessionDto,
  RegisterAudioStemDto,
  IngestBatchRequest,
} from '@arcnotesai/shared';

@Controller('capture')
export class CaptureController {
  constructor(private readonly captureService: CaptureService) {}

  private verifyToken(token?: string) {
    const expected = process.env.LOCAL_EXTENSION_TOKEN || 'change-this-local-extension-token';
    const workerExpected = process.env.WORKER_API_TOKEN;
    if (token && (token === expected || (workerExpected && token === workerExpected))) {
      return true;
    }
    // Allow local development calls without token if not set
    if (!process.env.LOCAL_EXTENSION_TOKEN && !process.env.WORKER_API_TOKEN) {
      return true;
    }
    throw new UnauthorizedException('Invalid or missing capture authentication token');
  }

  @Post('sessions')
  async createSession(
    @Headers('x-capture-token') token: string | undefined,
    @Body() body: CreateCaptureSessionDto,
  ) {
    this.verifyToken(token);
    return this.captureService.createSession(body);
  }

  @Post('sessions/:id/stems')
  async registerStem(
    @Headers('x-capture-token') token: string | undefined,
    @Param('id') id: string,
    @Body() body: RegisterAudioStemDto,
  ) {
    this.verifyToken(token);
    return this.captureService.registerStem(id, body);
  }

  @Post('sessions/:id/segments/batch')
  async ingestBatch(
    @Headers('x-capture-token') token: string | undefined,
    @Param('id') id: string,
    @Body() body: IngestBatchRequest,
  ) {
    this.verifyToken(token);
    return this.captureService.ingestBatch(id, body);
  }

  @Post('sessions/:id/complete')
  async completeSession(
    @Headers('x-capture-token') token: string | undefined,
    @Param('id') id: string,
  ) {
    this.verifyToken(token);
    return this.captureService.completeSession(id);
  }

  @Get('sessions/:id')
  async getSession(
    @Headers('x-capture-token') token: string | undefined,
    @Param('id') id: string,
  ) {
    this.verifyToken(token);
    return this.captureService.getSession(id);
  }
}

import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  getHealth() {
    // Minimal liveness payload — never expose versions, secrets, or stack info
    return { status: 'ok' };
  }
}

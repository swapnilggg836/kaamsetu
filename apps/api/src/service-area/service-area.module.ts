import { Body, Controller, Get, HttpCode, HttpStatus, Module, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { locationValidationInputSchema } from '@kaamsetu/shared';
import { z } from 'zod';
import { Public } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ServiceAreaService } from './service-area.service';

@ApiTags('service-area')
@Controller('service-area')
export class ServiceAreaController {
  constructor(private readonly serviceAreaService: ServiceAreaService) {}

  @Public()
  @Get('config')
  getConfig() {
    return this.serviceAreaService.getActiveConfig();
  }

  @Public()
  @Get('villages')
  listVillages(@Query('q') q?: string) {
    return this.serviceAreaService.listVillages(q);
  }

  @Public()
  @Post('validate')
  @HttpCode(HttpStatus.OK)
  validateLocation(
    @Body(new ZodValidationPipe(locationValidationInputSchema))
    body: z.infer<typeof locationValidationInputSchema>,
  ) {
    return this.serviceAreaService.validateYeolaLocation(body);
  }
}

@Module({
  controllers: [ServiceAreaController],
  providers: [ServiceAreaService],
  exports: [ServiceAreaService],
})
export class ServiceAreaModule {}

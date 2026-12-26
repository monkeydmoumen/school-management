import { Controller, Post, Body, Get, Param, BadRequestException } from '@nestjs/common';
import { AdmissionsService } from './admissions.service';

@Controller('public/admissions')
export class AdmissionsController {
  constructor(private readonly admissionsService: AdmissionsService) {}

  @Get('form/:slug')
  async getPublicFormData(@Param('slug') slug: string) {
    return this.admissionsService.getPublicFormData(slug);
  }

  @Post('submit/:slug')
  async submitApplication(@Param('slug') slug: string, @Body() body: any) {
    return this.admissionsService.submitApplication(slug, body);
  }

  @Get('track/:referenceNumber')
  async trackApplication(@Param('referenceNumber') referenceNumber: string) {
    return this.admissionsService.trackApplication(referenceNumber);
  }

  @Post('submit-bulk/:slug')
  async submitApplicationsBulk(@Param('slug') slug: string, @Body() body: any[]) {
    if (!Array.isArray(body)) {
      throw new BadRequestException('Body must be an array of applications');
    }
    return this.admissionsService.submitApplicationsBulk(slug, body);
  }
  
}
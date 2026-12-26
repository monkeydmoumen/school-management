import { Controller, Get, Post, Body, UseGuards, Req, Param, BadRequestException, UseInterceptors, UploadedFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { StudentService } from './student.service';
import { StudentGuard } from '../auth/guards/student.guard';

@Controller('student')
@UseGuards(StudentGuard)
export class StudentController {
  constructor(private readonly studentService: StudentService) {}

  @Get('my-dashboard')
  async getMyDashboard(@Req() req: any) {
    return this.studentService.getMyDashboard(req.user.sub, req.user.schoolId);
  }

  @Get('subject/:assignmentId')
  async getSubjectFeed(@Req() req: any, @Param('assignmentId') assignmentId: string) {
    return this.studentService.getSubjectFeed(req.user.sub, req.user.schoolId, assignmentId);
  }

  @Post('submit')
  async submitAssignment(@Req() req: any, @Body() body: any) {
    if (!body.activityId || (!body.content && (!body.attachments || body.attachments.length === 0))) {
      throw new BadRequestException('activityId and content or attachments are required');
    }
    return this.studentService.submitAssignment(req.user.sub, req.user.schoolId, body);
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({
      destination: './uploads',
      filename: (req, file, cb) => {
        const randomName = Array(32).fill(null).map(() => (Math.round(Math.random() * 16)).toString(16)).join('');
        return cb(null, `${randomName}${extname(file.originalname)}`);
      }
    })
  }))
  uploadFile(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded');
    return { url: `http://localhost:3000/uploads/${file.filename}` };
  }

  @Get('report-card')
  async getReportCard(@Req() req: any) {
    return this.studentService.getReportCard(req.user.sub, req.user.schoolId);
  }

  @Get('attendance')
  async getMyAttendance(@Req() req: any) {
    return this.studentService.getMyAttendance(req.user.sub, req.user.schoolId);
  }
}

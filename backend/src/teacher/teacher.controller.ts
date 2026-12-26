import { Controller, Get, Post, Body, UseGuards, Req, Param, Query, BadRequestException, UseInterceptors, UploadedFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { TeacherService } from './teacher.service';
import { TeacherGuard } from '../auth/guards/teacher.guard';

@Controller('teacher')
@UseGuards(TeacherGuard)
export class TeacherController {
  constructor(private readonly teacherService: TeacherService) {}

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

  @Get('my-classes')
  async getMyClasses(@Req() req: any) {
    return this.teacherService.getMyClasses(req.user.sub, req.user.schoolId);
  }

  @Get('my-absences')
  async getMyAbsences(@Req() req: any) {
    return this.teacherService.getMyAbsences(req.user.sub, req.user.schoolId);
  }

  @Post('posts')
  async createPost(@Req() req: any, @Body() body: any) {
    if (!body.teachingAssignmentId || !body.title || !body.type) {
      throw new BadRequestException('teachingAssignmentId, title, and type are required');
    }
    return this.teacherService.createPost(req.user.sub, req.user.schoolId, body);
  }

  @Get('posts/:assignmentId')
  async getClassFeed(@Req() req: any, @Param('assignmentId') assignmentId: string) {
    return this.teacherService.getClassFeed(req.user.sub, req.user.schoolId, assignmentId);
  }

  @Post('grade')
  async gradeSubmission(@Req() req: any, @Body() body: any) {
    if (!body.activityId || !body.studentId || body.score === undefined) {
      throw new BadRequestException('activityId, studentId, and score are required');
    }
    return this.teacherService.gradeSubmission(req.user.sub, req.user.schoolId, body);
  }

  @Post('grade-bulk')
  async postExamGrades(@Req() req: any, @Body() body: any) {
    if (!body.activityId || !body.grades || !Array.isArray(body.grades)) {
      throw new BadRequestException('activityId and an array of grades are required');
    }
    return this.teacherService.postExamGrades(req.user.sub, req.user.schoolId, body);
  }

  @Get('assignment/:id/students')
  async getAssignmentStudents(@Req() req: any, @Param('id') id: string) {
    return this.teacherService.getAssignmentStudents(req.user.sub, req.user.schoolId, id);
  }

  @Get('assignment/:id/attendance')
  async getAssignmentAttendance(
    @Req() req: any,
    @Param('id') id: string,
    @Query('date') date?: string,
  ) {
    return this.teacherService.getAssignmentAttendance(req.user.sub, req.user.schoolId, id, date);
  }

  @Post('assignment/:id/attendance')
  async saveAssignmentAttendance(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { date: string; records: Array<{ studentId: string; status: any; notes?: string }> },
  ) {
    if (!body.date || !Array.isArray(body.records)) {
      throw new BadRequestException('date and records array are required');
    }
    return this.teacherService.saveAssignmentAttendance(req.user.sub, req.user.schoolId, id, body);
  }
}

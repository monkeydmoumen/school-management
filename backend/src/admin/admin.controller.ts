import { Controller, Post, Patch, Body, Get, Delete, Query, UseGuards, Req, BadRequestException, Param } from '@nestjs/common';
import { AdminService, DistributionStrategy } from './admin.service';
import { AdminGuard } from '../auth/guards/admin.guard';

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Post('levels')
  async createLevel(@Req() req: any, @Body() body: { name: string; order: number }) {
    if (!body.name || body.order === undefined) throw new BadRequestException('Name and order are required');
    return this.adminService.createLevel(req.user.schoolId, body.name, body.order);
  }

  @Get('levels')
  async getLevels(@Req() req: any) {
    return this.adminService.getLevels(req.user.schoolId);
  }

  @Post('subjects')
  async createSubjectWithDepartment(
    @Req() req: any,
    @Body() body: { departmentId: string; code: string; name: string; coefficient?: number },
  ) {
    if (!body.departmentId || !body.code || !body.name) {
      throw new BadRequestException('departmentId, code, and name are required');
    }
    return this.adminService.createSubjectWithDepartment(
      req.user.schoolId,
      body.departmentId,
      body.code,
      body.name,
      body.coefficient !== undefined ? Number(body.coefficient) : 1.0,
    );
  }

  @Delete('levels/:levelId/subjects/:subjectId')
  async unassignSubjectFromLevel(
    @Req() req: any,
    @Param('levelId') levelId: string,
    @Param('subjectId') subjectId: string,
  ) {
    return this.adminService.unassignSubjectFromLevel(req.user.schoolId, levelId, subjectId);
  }

  @Post('levels/assign-subject')
  async assignSubject(@Body() body: { levelId: string; subjectId: string; coefficient?: number }) {
    if (!body.levelId || !body.subjectId) throw new BadRequestException('Level ID and Subject ID are required');
    return this.adminService.assignSubjectToLevel(body.levelId, body.subjectId, body.coefficient);
  }

  @Post('levels/:levelId/subjects/:subjectId/coefficient')
  async updateLevelSubjectCoefficientPost(
    @Req() req: any,
    @Param('levelId') levelId: string,
    @Param('subjectId') subjectId: string,
    @Body() body: { coefficient: number },
  ) {
    if (body.coefficient === undefined) throw new BadRequestException('coefficient is required');
    return this.adminService.updateLevelSubjectCoefficient(req.user.schoolId, levelId, subjectId, body.coefficient);
  }

  @Patch('levels/:levelId/subjects/:subjectId/coefficient')
  async updateLevelSubjectCoefficientPatch(
    @Req() req: any,
    @Param('levelId') levelId: string,
    @Param('subjectId') subjectId: string,
    @Body() body: { coefficient: number },
  ) {
    if (body.coefficient === undefined) throw new BadRequestException('coefficient is required');
    return this.adminService.updateLevelSubjectCoefficient(req.user.schoolId, levelId, subjectId, body.coefficient);
  }

  @Post('classrooms')
  async createClassroom(@Req() req: any, @Body() body: { levelId: string; name: string; academicYearId: string }) {
    if (!body.levelId || !body.name || !body.academicYearId) throw new BadRequestException('Level ID, Name, and Academic Year ID are required');
    return this.adminService.createClassroom(req.user.schoolId, body.levelId, body.name, body.academicYearId);
  }

  @Post('academic-years')
  async createAcademicYear(
    @Req() req: any,
    @Body() body: { name: string; startDate: string; endDate: string; status?: 'UPCOMING' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED' },
  ) {
    if (!body.name || !body.startDate || !body.endDate) throw new BadRequestException('Name, startDate, and endDate are required');
    return this.adminService.createAcademicYear(req.user.schoolId, body.name, body.startDate, body.endDate, body.status || 'ACTIVE');
  }

  @Patch('academic-years/:id/status')
  async updateAcademicYearStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: 'UPCOMING' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED' },
  ) {
    if (!body.status) throw new BadRequestException('Status is required');
    return this.adminService.updateAcademicYearStatus(req.user.schoolId, id, body.status);
  }

  @Get('academic-years')
  async getAcademicYears(@Req() req: any) {
    return this.adminService.getAcademicYears(req.user.schoolId);
  }

  @Post('levels/assign-subjects')
  async assignSubjects(@Body() body: { levelId: string; subjectIds: string[] }) {
    if (!body.levelId || !body.subjectIds || !Array.isArray(body.subjectIds)) {
      throw new BadRequestException('levelId and subjectIds (array) are required');
    }
    return this.adminService.assignSubjectsToLevel(body.levelId, body.subjectIds);
  }

  // ==========================================
  // ADMISSIONS DASHBOARD ROUTES
  // ==========================================

  @Get('admissions/applications')
  async getApplications(@Req() req: any) {
    return this.adminService.getApplications(req.user.schoolId);
  }

  @Post('admissions/applications/:id/approve')
  async approveApplication(@Req() req: any, @Param('id') id: string) {
    return this.adminService.approveApplication(id, req.user.schoolId, req.user.sub);
  }

  @Post('admissions/applications/:id/reject')
  async rejectApplication(@Req() req: any, @Param('id') id: string, @Body() body: { notes: string }) {
    if (!body.notes) throw new BadRequestException('Rejection notes are required');
    return this.adminService.rejectApplication(id, req.user.schoolId, req.user.sub, body.notes);
  }

  @Post('students/bulk-import')
  async bulkImportStudents(@Req() req: any, @Body() body: { academicYearId: string; students: any[] }) {
    if (!body.academicYearId || !body.students || !Array.isArray(body.students)) {
      throw new BadRequestException('academicYearId and an array of students are required');
    }
    return this.adminService.bulkImportStudents(req.user.schoolId, body.academicYearId, body.students);
  }

  // ==========================================
  // TEACHER ROUTES
  // ==========================================

  @Post('teachers')
  async createTeacher(
    @Req() req: any, 
    @Body() body: { 
      email: string; 
      password: string; 
      firstName: string; 
      lastName: string; 
      employeeNumber?: string;
      departmentId?: string; 
      title?: string;
      bio?: string;
      phone?: string;
      officeLocation?: string;
    }
  ) {
    if (!body.email || !body.password || !body.firstName || !body.lastName) {
      throw new BadRequestException('Email, password, firstName, and lastName are required');
    }
    return this.adminService.createTeacher(req.user.schoolId, body);
  }

  @Get('teachers')
  async getTeachers(@Req() req: any) {
    return this.adminService.getTeachers(req.user.schoolId);
  }

  @Post('assign-teacher')
  async assignTeacher(
    @Req() req: any,
    @Body() body: { teacherId: string; classroomId: string; subjectIds?: string[] },
  ) {
    if (!body.teacherId || !body.classroomId) {
      throw new BadRequestException('teacherId and classroomId are required');
    }
    return this.adminService.assignTeacher(req.user.schoolId, body.teacherId, body.classroomId, body.subjectIds);
  }

  @Delete('teaching-assignments/:id')
  async unassignTeachingAssignment(@Req() req: any, @Param('id') id: string) {
    return this.adminService.unassignTeachingAssignment(req.user.schoolId, id);
  }

  @Post('teachers/:id')
  async updateTeacher(@Req() req: any, @Param('id') teacherId: string, @Body() body: any) {
    return this.adminService.updateTeacher(req.user.schoolId, teacherId, body);
  }

  @Post('teachers/:id/specializations')
  async updateTeacherSpecializations(
    @Req() req: any,
    @Param('id') teacherId: string,
    @Body() body: { specializationIds: string[] }
  ) {
    if (!body.specializationIds || !Array.isArray(body.specializationIds)) {
      throw new BadRequestException('specializationIds array is required');
    }
    return this.adminService.updateTeacher(req.user.schoolId, teacherId, body);
  }

  // ==========================================
  // DEPARTMENT ROUTES
  // ==========================================

  @Post('departments')
  async createDepartment(@Req() req: any, @Body() body: { name: string; description?: string }) {
    if (!body.name) throw new BadRequestException('Department name is required');
    return this.adminService.createDepartment(req.user.schoolId, body.name, body.description);
  }

  @Get('departments')
  async getDepartments(@Req() req: any) {
    return this.adminService.getDepartments(req.user.schoolId);
  }
    @Post('enroll-student')
  async enrollStudent(@Req() req: any, @Body() body: { studentId: string; classroomId: string; academicYearId: string }) {
    return this.adminService.enrollStudent(req.user.schoolId, body.studentId, body.classroomId, body.academicYearId);
  }
  @Get('students')
async getStudents(@Req() req: any) {
  return this.adminService.getStudents(req.user.schoolId);
}
  @Get('classrooms')
  async getClassrooms(@Req() req: any) {
    return this.adminService.getClassrooms(req.user.schoolId);
  }
    @Post('reset-password')
  async resetPassword(@Req() req: any, @Body() body: { email: string }) {
    if (!body.email) throw new BadRequestException('Email is required');
    return this.adminService.resetStudentPassword(req.user.schoolId, body.email);
  }
    @Post('subjects/:id')
  async updateSubject(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.adminService.updateSubject(req.user.schoolId, id, body);
  }
    @Get('metadata')
  async getMetadata() {
    return this.adminService.getActivityTypes();
  }
  @Post('toggle-admissions')
  async toggleAdmissions(@Req() req: any, @Body() body: { isOpen: boolean, startDate?: string, endDate?: string }) {
    return this.adminService.toggleAdmissions(req.user.schoolId, body.isOpen, body.startDate, body.endDate);
  }
    @Get('school-settings')
  async getSchoolSettings(@Req() req: any) {
    return this.adminService.getSchoolSettings(req.user.schoolId);
  }
  @Post('preview-distribution')
  async previewDistribution(
    @Req() req: any,
    @Body() body: { levelId: string; academicYearId: string; strategy?: DistributionStrategy; k?: number },
  ) {
    return this.adminService.previewDistribution(
      req.user.schoolId,
      body.levelId,
      body.academicYearId,
      body.strategy || 'balanced_avg',
      body.k,
    );
  }

  @Post('apply-distribution')
  async applyDistribution(
    @Req() req: any,
    @Body() body: { academicYearId: string; assignments: Array<{ classroomId: string; studentIds: string[] }> },
  ) {
    return this.adminService.applyDistribution(req.user.schoolId, body.academicYearId, body.assignments);
  }

  @Delete('enrollments/:id')
  async unassignEnrollment(@Req() req: any, @Param('id') id: string) {
    return this.adminService.unassignEnrollment(req.user.schoolId, id);
  }

  @Delete('classrooms/:id/enrollments')
  async clearClassroomEnrollments(@Req() req: any, @Param('id') id: string) {
    return this.adminService.clearClassroomEnrollments(req.user.schoolId, id);
  }

  @Post('classrooms/clear-all')
  async clearAllEnrollments(@Req() req: any, @Body() body: { levelId?: string }) {
    return this.adminService.clearAllEnrollments(req.user.schoolId, body?.levelId);
  }

  @Get('overview')
  async getOverview(@Req() req: any) {
    return this.adminService.getOverview(req.user.schoolId);
  }

  @Get('teacher-absences')
  async getTeacherAbsences(@Req() req: any) {
    return this.adminService.getTeacherAbsences(req.user.schoolId);
  }

  @Post('teacher-absences')
  async createTeacherAbsence(
    @Req() req: any,
    @Body() body: { teacherId: string; date: string; endDate?: string; status?: 'ABSENT' | 'LATE' | 'EXCUSED'; reason?: string; notifyStudents?: boolean },
  ) {
    if (!body.teacherId || !body.date) {
      throw new BadRequestException('teacherId and date are required');
    }
    return this.adminService.createTeacherAbsence(req.user.schoolId, req.user.sub, body);
  }

  @Delete('teacher-absences/:id')
  async deleteTeacherAbsence(@Req() req: any, @Param('id') id: string) {
    return this.adminService.deleteTeacherAbsence(req.user.schoolId, id);
  }

  @Get('attendance')
  async getStudentAttendance(
    @Req() req: any,
    @Query('classroomId') classroomId?: string,
    @Query('date') date?: string,
    @Query('studentId') studentId?: string,
  ) {
    return this.adminService.getStudentAttendance(req.user.schoolId, { classroomId, date, studentId });
  }

  @Delete('classrooms/:id')
  async deleteClassroom(@Req() req: any, @Param('id') id: string) {
    return this.adminService.deleteClassroom(req.user.schoolId, id);
  }
}
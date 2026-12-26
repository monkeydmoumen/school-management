import { Injectable, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import * as bcrypt from 'bcrypt';
import { EnrollmentStatus } from '@prisma/client';

export type DistributionStrategy =
  | 'balanced_avg'
  | 'tiered_avg'
  | 'balanced_gender'
  | 'kmeans_geo'
  | 'alphabetical';

@Injectable()
export class AdminService {
  constructor(
    private prisma: PrismaService,
    private mailService: MailService,
  ) {}

  async createLevel(schoolId: string, name: string, order: number) {
    return this.prisma.level.create({
      data: { schoolId, name, order },
    });
  }

  async getLevels(schoolId: string) {
    return this.prisma.level.findMany({
      where: { schoolId },
      include: {
        levelSubjects: {
          include: {
            subject: {
              include: { department: true },
            },
          },
        },
        _count: {
          select: { classrooms: true, students: true },
        },
      },
      orderBy: { order: 'asc' },
    });
  }

  async createSubjectWithDepartment(
    schoolId: string,
    departmentId: string,
    code: string,
    name: string,
    coefficient = 1.0,
  ) {
    return this.prisma.subject.create({
      data: { schoolId, departmentId, code, name, coefficient },
    });
  }

  async unassignSubjectFromLevel(schoolId: string, levelId: string, subjectId: string) {
    const level = await this.prisma.level.findUnique({ where: { id: levelId } });
    if (!level || level.schoolId !== schoolId) {
      throw new BadRequestException('Level not found');
    }

    await this.prisma.levelSubject.deleteMany({
      where: { levelId, subjectId },
    });

    return { message: 'Subject unassigned from level' };
  }

  async assignSubjectToLevel(levelId: string, subjectId: string, coefficient?: number) {
    const existing = await this.prisma.levelSubject.findUnique({
      where: { levelId_subjectId: { levelId, subjectId } },
    });
    if (existing) throw new ConflictException('Subject already assigned to this level');

    const subject = await this.prisma.subject.findUnique({ where: { id: subjectId } });
    if (!subject) throw new BadRequestException('Subject not found');

    return this.prisma.levelSubject.create({
      data: {
        levelId,
        subjectId,
        coefficient: coefficient !== undefined ? Number(coefficient) : subject.coefficient,
      },
    });
  }

  async updateLevelSubjectCoefficient(
    schoolId: string,
    levelId: string,
    subjectId: string,
    coefficient: number,
  ) {
    const numCoeff = Number(coefficient);
    if (!Number.isFinite(numCoeff) || numCoeff <= 0) {
      throw new BadRequestException('Coefficient must be a positive number');
    }

    const level = await this.prisma.level.findUnique({ where: { id: levelId } });
    if (!level || level.schoolId !== schoolId) {
      throw new BadRequestException('Level not found');
    }

    const existing = await this.prisma.levelSubject.findUnique({
      where: { levelId_subjectId: { levelId, subjectId } },
    });
    if (!existing) {
      throw new BadRequestException('Subject is not assigned to this level');
    }

    return this.prisma.levelSubject.update({
      where: { id: existing.id },
      data: { coefficient: numCoeff },
    });
  }

  async createClassroom(schoolId: string, levelId: string, name: string, academicYearId: string) {
    return this.prisma.classroom.create({
      data: { levelId, name, academicYearId },
    });
  }

  async createAcademicYear(
    schoolId: string,
    name: string,
    startDate: string,
    endDate: string,
    status: 'UPCOMING' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED' = 'ACTIVE',
  ) {
    if (status === 'ACTIVE') {
      await this.prisma.academicYear.updateMany({
        where: { schoolId, status: 'ACTIVE' },
        data: { status: 'COMPLETED' },
      });
    }

    return this.prisma.academicYear.create({
      data: {
        schoolId,
        name,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        status,
      },
    });
  }

  async updateAcademicYearStatus(
    schoolId: string,
    academicYearId: string,
    status: 'UPCOMING' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED',
  ) {
    const year = await this.prisma.academicYear.findUnique({ where: { id: academicYearId } });
    if (!year || year.schoolId !== schoolId) {
      throw new BadRequestException('Academic year not found');
    }

    if (status === 'ACTIVE') {
      await this.prisma.academicYear.updateMany({
        where: { schoolId, status: 'ACTIVE', id: { not: academicYearId } },
        data: { status: 'COMPLETED' },
      });
    }

    return this.prisma.academicYear.update({
      where: { id: academicYearId },
      data: { status },
    });
  }

  async assignSubjectsToLevel(levelId: string, subjectIds: string[]) {
    const subjects = await this.prisma.subject.findMany({
      where: { id: { in: subjectIds } },
      select: { id: true, coefficient: true },
    });
    const coeffMap = new Map(subjects.map((s) => [s.id, s.coefficient]));

    const data = subjectIds.map((subjectId) => ({
      levelId,
      subjectId,
      coefficient: coeffMap.get(subjectId) ?? 1.0,
    }));

    return this.prisma.levelSubject.createMany({
      data,
      skipDuplicates: true,
    });
  }

  async getApplications(schoolId: string) {
    return this.prisma.studentApplication.findMany({
      where: { schoolId },
      include: {
        requestedLevel: true,
        academicYear: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async approveApplication(applicationId: string, schoolId: string, adminUserId: string) {
    const app = await this.prisma.studentApplication.findUnique({
      where: { id: applicationId },
      include: { school: true },
    });

    if (!app || app.schoolId !== schoolId) {
      throw new BadRequestException('Application not found');
    }
    if (app.status !== 'PENDING') {
      throw new BadRequestException('Application is not pending');
    }

    const adminMembership = await this.prisma.schoolMembership.findUnique({
      where: { userId_schoolId: { userId: adminUserId, schoolId } },
    });

    const rawPassword = `Stu-${Math.floor(1000 + Math.random() * 9000)}`;
    const hashedPassword = await bcrypt.hash(rawPassword, 10);

    const sanitize = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, '');
    const emailBase = `${sanitize(app.studentFirstName)}.${sanitize(app.studentLastName)}`;
    const email = `${emailBase}.${Math.floor(1000 + Math.random() * 9000)}@${app.schoolId.substring(0, 8)}.school.com`;

    const result = await this.prisma.$transaction(async (prisma) => {
      const user = await prisma.user.create({
        data: {
          email,
          passwordHash: hashedPassword,
          profile: {
            create: {
              firstName: app.studentFirstName,
              lastName: app.studentLastName,
              dateOfBirth: app.dateOfBirth,
              gender: app.gender,
              avatarUrl: app.studentPhotoUrl,
              addressLine1: app.address,
              city: app.city,
              stateProvince: app.stateProvince,
              postalCode: app.postalCode,
            },
          },
        },
      });

      const membership = await prisma.schoolMembership.create({
        data: {
          userId: user.id,
          schoolId,
          role: 'STUDENT',
        },
      });

      const student = await prisma.student.create({
        data: {
          membershipId: membership.id,
          schoolId,
          levelId: app.requestedLevelId,
          studentNumber: `STU-${Math.floor(10000 + Math.random() * 90000)}`,
          latitude: app.latitude,
          longitude: app.longitude,
          applicationId: app.id,
        },
      });

      await prisma.studentApplication.update({
        where: { id: applicationId },
        data: {
          status: 'APPROVED',
          reviewedByMembershipId: adminMembership?.id,
        },
      });

      return { user, membership, student, rawPassword };
    });

    let emailResult: { sent: boolean; previewUrl?: string; mode: string; error?: string } | null = null;
    if (app.fatherEmail) {
      emailResult = await this.mailService.sendStudentApprovalEmail({
        to: app.fatherEmail,
        fatherName: app.fatherName,
        studentName: `${app.studentFirstName} ${app.studentLastName}`,
        schoolName: app.school.name,
        studentNumber: result.student.studentNumber,
        studentEmail: result.user.email,
        studentPassword: result.rawPassword,
      });
    }

    return {
      message: 'Application approved successfully',
      studentEmail: result.user.email,
      studentPassword: result.rawPassword,
      studentNumber: result.student.studentNumber,
      studentId: result.student.id,
      fatherEmail: app.fatherEmail || null,
      emailStatus: emailResult,
    };
  }

  async rejectApplication(applicationId: string, schoolId: string, adminUserId: string, notes: string) {
    const adminMembership = await this.prisma.schoolMembership.findUnique({
      where: { userId_schoolId: { userId: adminUserId, schoolId } },
    });

    return this.prisma.studentApplication.update({
      where: { id: applicationId },
      data: {
        status: 'REJECTED',
        reviewNotes: notes,
        reviewedByMembershipId: adminMembership?.id,
      },
    });
  }

  async bulkImportStudents(schoolId: string, academicYearId: string, students: any[]) {
    const results = { success: 0, failed: 0, errors: [] as string[] };
    const levels = await this.prisma.level.findMany({ where: { schoolId } });
    const classrooms = await this.prisma.classroom.findMany({ where: { academicYearId }, include: { level: true } });

    for (const row of students) {
      try {
        const level = levels.find(l => l.name.toLowerCase() === row.levelName?.toLowerCase());
        const classroom = classrooms.find(c => c.name.toLowerCase() === row.classroomName?.toLowerCase() && c.levelId === level?.id);

        if (!level || !classroom) throw new Error(`Level "${row.levelName}" or Classroom "${row.classroomName}" not found.`);

        const rawPassword = `Stu-${Math.floor(1000 + Math.random() * 9000)}`;
        const hashedPassword = await bcrypt.hash(rawPassword, 10);
        const email = `${row.firstName.toLowerCase()}.${row.lastName.toLowerCase()}.${Math.floor(1000 + Math.random() * 9000)}@${schoolId.substring(0,8)}.school.com`;
        const studentNumber = `STU-${Math.floor(10000 + Math.random() * 90000)}`;

        await this.prisma.$transaction(async (prisma) => {
          const user = await prisma.user.create({
            data: {
              email, passwordHash: hashedPassword,
              profile: { create: { firstName: row.firstName, lastName: row.lastName, dateOfBirth: new Date(row.dateOfBirth), gender: row.gender, phone: row.parentPhone } },
            },
          });
          const membership = await prisma.schoolMembership.create({ data: { userId: user.id, schoolId, role: 'STUDENT' } });
          const student = await prisma.student.create({ data: { membershipId: membership.id, schoolId, studentNumber } });
          await prisma.enrollment.create({ data: { studentId: student.id, classroomId: classroom.id, academicYearId, status: 'ACTIVE' } });
        });
        results.success++;
      } catch (error: any) {
        results.failed++;
        results.errors.push(`Failed for ${row.firstName} ${row.lastName}: ${error.message}`);
      }
    }
    return results;
  }

  async createTeacher(schoolId: string, data: any) {
    const hashedPassword = await bcrypt.hash(data.password, 10);

    return this.prisma.$transaction(async (prisma) => {
      const user = await prisma.user.create({
        data: {
          email: data.email,
          passwordHash: hashedPassword,
          profile: { create: { firstName: data.firstName, lastName: data.lastName, phone: data.phone } },
        },
      });

      const membership = await prisma.schoolMembership.create({
        data: { userId: user.id, schoolId, role: 'TEACHER' },
      });

      const teacher = await prisma.teacher.create({
        data: {
          membershipId: membership.id,
          schoolId: schoolId,
          employeeNumber: data.employeeNumber || `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
          departmentId: data.departmentId,
          title: data.title,
          bio: data.bio,
          phone: data.phone,
          officeLocation: data.officeLocation,
        },
        include: { department: true }
      });

      return { user, teacher };
    });
  }

  async getTeachers(schoolId: string) {
    return this.prisma.teacher.findMany({
      where: { schoolId },
      include: {
        department: true,
        specializations: true,
        membership: { include: { user: { include: { profile: true } } } },
        teachingAssignments: {
          include: {
            classroom: { include: { level: true } },
            subject: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        absences: {
          orderBy: { date: 'desc' },
          take: 5,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getAcademicYears(schoolId: string) {
    return this.prisma.academicYear.findMany({
      where: { schoolId },
      include: {
        _count: { select: { classrooms: true, enrollments: true } },
      },
      orderBy: { startDate: 'desc' },
    });
  }

  async assignTeacher(schoolId: string, teacherId: string, classroomId: string, subjectIds?: string[]) {
    const teacher = await this.prisma.teacher.findUnique({
      where: { id: teacherId },
      include: { department: true },
    });
    if (!teacher || teacher.schoolId !== schoolId) throw new BadRequestException('Teacher not found');

    const classroom = await this.prisma.classroom.findUnique({
      where: { id: classroomId },
      include: { level: true },
    });
    if (!classroom || classroom.level.schoolId !== schoolId) {
      throw new BadRequestException('Classroom not found');
    }

    let targetSubjectIds: string[] = [];
    if (subjectIds && subjectIds.length > 0) {
      const validLevelSubjects = await this.prisma.levelSubject.findMany({
        where: {
          levelId: classroom.levelId,
          subjectId: { in: subjectIds },
        },
        select: { subjectId: true },
      });
      targetSubjectIds = validLevelSubjects.map((ls) => ls.subjectId);
    } else {
      if (!teacher.departmentId) throw new BadRequestException('Teacher has no department assigned');
      const subjects = await this.prisma.levelSubject.findMany({
        where: {
          levelId: classroom.levelId,
          subject: { departmentId: teacher.departmentId },
        },
        select: { subjectId: true },
      });
      targetSubjectIds = subjects.map((s) => s.subjectId);
    }

    if (targetSubjectIds.length === 0) {
      throw new BadRequestException(`No matching subjects found for this department in ${classroom.name}`);
    }

    const assignments = targetSubjectIds.map((subjectId) => ({
      teacherId,
      classroomId,
      subjectId,
    }));

    return this.prisma.teachingAssignment.createMany({
      data: assignments,
      skipDuplicates: true,
    });
  }

  async unassignTeachingAssignment(schoolId: string, assignmentId: string) {
    const assignment = await this.prisma.teachingAssignment.findUnique({
      where: { id: assignmentId },
      include: { teacher: true },
    });
    if (!assignment || assignment.teacher.schoolId !== schoolId) {
      throw new BadRequestException('Teaching assignment not found');
    }

    await this.prisma.teachingAssignment.delete({ where: { id: assignmentId } });
    return { message: 'Teaching assignment removed' };
  }

  async createDepartment(schoolId: string, name: string, description?: string) {
    return this.prisma.department.create({
      data: { schoolId, name, description },
    });
  }

  async getDepartments(schoolId: string) {
    return this.prisma.department.findMany({
      where: { schoolId },
      include: {
        subjects: {
          include: {
            levelSubjects: {
              include: { level: true },
            },
          },
          orderBy: { name: 'asc' },
        },
        _count: {
          select: { teachers: true },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async updateTeacher(schoolId: string, teacherId: string, data: any) {
    const teacher = await this.prisma.teacher.findUnique({ where: { id: teacherId } });
    if (!teacher || teacher.schoolId !== schoolId) {
      throw new BadRequestException('Teacher not found');
    }

    const updateData: any = {};
    if (data.departmentId !== undefined) updateData.departmentId = data.departmentId || null;
    if (data.title !== undefined) updateData.title = data.title;
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.officeLocation !== undefined) updateData.officeLocation = data.officeLocation;
    if (data.bio !== undefined) updateData.bio = data.bio;
    if (Array.isArray(data.specializationIds)) {
      updateData.specializations = {
        set: data.specializationIds.map((id: string) => ({ id })),
      };
    }

    return this.prisma.teacher.update({
      where: { id: teacherId },
      data: updateData,
      include: { department: true, specializations: true },
    });
  }

  async enrollStudent(schoolId: string, studentId: string, classroomId: string, academicYearId: string) {
    const [student, classroom, academicYear] = await Promise.all([
      this.prisma.student.findUnique({ where: { id: studentId } }),
      this.prisma.classroom.findUnique({ where: { id: classroomId }, include: { level: true } }),
      this.prisma.academicYear.findUnique({ where: { id: academicYearId } }),
    ]);

    if (!student || student.schoolId !== schoolId) throw new BadRequestException('Student not found');
    if (!classroom || classroom.level.schoolId !== schoolId) throw new BadRequestException('Classroom not found');
    if (!academicYear || academicYear.schoolId !== schoolId) throw new BadRequestException('Academic year not found');

    return this.prisma.enrollment.upsert({
      where: { studentId_academicYearId: { studentId, academicYearId } },
      update: { classroomId, status: 'ACTIVE' },
      create: { studentId, classroomId, academicYearId, status: 'ACTIVE' },
    });
  }

  async getStudents(schoolId: string) {
    return this.prisma.student.findMany({
      where: { schoolId },
      include: {
        level: true,
        application: true,
        membership: {
          include: {
            user: {
              include: {
                profile: true,
              },
            },
          },
        },
        enrollments: {
          include: {
            classroom: { include: { level: true } },
            academicYear: true,
          },
        },
        attendance: {
          orderBy: { date: 'desc' },
          take: 20,
          include: {
            assignment: { include: { subject: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getClassrooms(schoolId: string) {
    return this.prisma.classroom.findMany({
      where: { level: { schoolId } },
      include: {
        level: true,
        academicYear: true,
        teachingAssignments: {
          include: {
            subject: true,
            teacher: {
              include: {
                department: true,
                membership: { include: { user: { include: { profile: true } } } },
              },
            },
          },
        },
        enrollments: {
          include: {
            student: {
              include: {
                application: true,
                membership: {
                  include: {
                    user: { include: { profile: true } },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async resetStudentPassword(schoolId: string, email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { memberships: { where: { schoolId } } },
    });

    if (!user || user.memberships.length === 0) {
      throw new BadRequestException('User not found in this school');
    }

    const role = user.memberships[0].role;
    const prefix = role === 'TEACHER' ? 'Tch' : 'Stu';
    const newRawPassword = `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
    const hashedPassword = await bcrypt.hash(newRawPassword, 10);

    await this.prisma.user.update({
      where: { email },
      data: { passwordHash: hashedPassword },
    });

    return {
      message: 'Password reset successfully',
      email,
      newPassword: newRawPassword,
    };
  }

  async getOverview(schoolId: string) {
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setUTCHours(23, 59, 59, 999);

    const [
      totalStudents,
      unassignedStudents,
      totalTeachers,
      totalClassrooms,
      totalLevels,
      totalDepartments,
      totalSubjects,
      pendingApplications,
      activeAcademicYear,
      todayStudentAbsences,
      activeTeacherAbsences,
    ] = await Promise.all([
      this.prisma.student.count({ where: { schoolId } }),
      this.prisma.student.count({ where: { schoolId, enrollments: { none: {} } } }),
      this.prisma.teacher.count({ where: { schoolId } }),
      this.prisma.classroom.count({ where: { level: { schoolId } } }),
      this.prisma.level.count({ where: { schoolId } }),
      this.prisma.department.count({ where: { schoolId } }),
      this.prisma.subject.count({ where: { schoolId } }),
      this.prisma.studentApplication.count({ where: { schoolId, status: 'PENDING' } }),
      this.prisma.academicYear.findFirst({ where: { schoolId, status: 'ACTIVE' } }),
      this.prisma.attendance.count({
        where: {
          student: { schoolId },
          status: 'ABSENT',
          date: { gte: startOfToday, lte: endOfToday },
        },
      }),
      this.prisma.teacherAbsence.count({
        where: {
          schoolId,
          date: { lte: endOfToday },
          OR: [{ endDate: null, date: { gte: startOfToday } }, { endDate: { gte: startOfToday } }],
        },
      }),
    ]);

    return {
      totalStudents,
      unassignedStudents,
      totalTeachers,
      totalClassrooms,
      totalLevels,
      totalDepartments,
      totalSubjects,
      pendingApplications,
      activeAcademicYear,
      todayStudentAbsences,
      activeTeacherAbsences,
    };
  }

  async getTeacherAbsences(schoolId: string) {
    return this.prisma.teacherAbsence.findMany({
      where: { schoolId },
      include: {
        teacher: {
          include: {
            department: true,
            membership: { include: { user: { include: { profile: true } } } },
            teachingAssignments: { include: { classroom: true, subject: true } },
          },
        },
      },
      orderBy: { date: 'desc' },
    });
  }

  async createTeacherAbsence(
    schoolId: string,
    adminUserId: string,
    data: {
      teacherId: string;
      date: string;
      endDate?: string;
      status?: 'ABSENT' | 'LATE' | 'EXCUSED';
      reason?: string;
      notifyStudents?: boolean;
    },
  ) {
    const teacher = await this.prisma.teacher.findUnique({
      where: { id: data.teacherId },
      include: {
        membership: { include: { user: { include: { profile: true } } } },
        teachingAssignments: {
          include: {
            classroom: {
              include: {
                enrollments: {
                  where: { status: 'ACTIVE' },
                  include: { student: { include: { membership: true } } },
                },
              },
            },
          },
        },
      },
    });
    if (!teacher || teacher.schoolId !== schoolId) {
      throw new BadRequestException('Teacher not found');
    }

    const adminMembership = await this.prisma.schoolMembership.findUnique({
      where: { userId_schoolId: { userId: adminUserId, schoolId } },
    });

    const absenceDate = new Date(data.date);
    const absenceEndDate = data.endDate ? new Date(data.endDate) : null;
    const status = data.status || 'ABSENT';
    const notifyStudents = data.notifyStudents !== false;

    const absence = await this.prisma.teacherAbsence.create({
      data: {
        schoolId,
        teacherId: teacher.id,
        date: absenceDate,
        endDate: absenceEndDate,
        status,
        reason: data.reason || null,
        notifyStudents,
        recordedById: adminMembership?.id || null,
      },
      include: {
        teacher: {
          include: {
            department: true,
            membership: { include: { user: { include: { profile: true } } } },
          },
        },
      },
    });

    if (notifyStudents) {
      const teacherName = `${teacher.membership.user.profile?.firstName || ''} ${teacher.membership.user.profile?.lastName || ''}`.trim();
      const studentUserIds = new Set<string>();
      for (const assignment of teacher.teachingAssignments) {
        for (const enr of assignment.classroom.enrollments) {
          studentUserIds.add(enr.student.membership.userId);
        }
      }

      if (studentUserIds.size > 0) {
        const dateLabel = absenceDate.toISOString().split('T')[0];
        await this.prisma.notification.createMany({
          data: Array.from(studentUserIds).map((userId) => ({
            userId,
            type: 'ATTENDANCE',
            title: `Teacher Absence: ${teacherName}`,
            content: `${teacherName} is marked ${status} on ${dateLabel}${data.reason ? ` — ${data.reason}` : ''}`,
            referenceId: absence.id,
            referenceType: 'TEACHER_ABSENCE',
          })),
        });
      }
    }

    return absence;
  }

  async deleteTeacherAbsence(schoolId: string, absenceId: string) {
    const absence = await this.prisma.teacherAbsence.findUnique({ where: { id: absenceId } });
    if (!absence || absence.schoolId !== schoolId) {
      throw new BadRequestException('Teacher absence record not found');
    }
    await this.prisma.teacherAbsence.delete({ where: { id: absenceId } });
    return { message: 'Teacher absence removed' };
  }

  async getStudentAttendance(
    schoolId: string,
    filters: { classroomId?: string; date?: string; studentId?: string },
  ) {
    const where: any = {
      student: { schoolId },
    };

    if (filters.studentId) where.studentId = filters.studentId;
    if (filters.classroomId) {
      where.assignment = { classroomId: filters.classroomId };
    }
    if (filters.date) {
      const start = new Date(filters.date);
      start.setUTCHours(0, 0, 0, 0);
      const end = new Date(filters.date);
      end.setUTCHours(23, 59, 59, 999);
      where.date = { gte: start, lte: end };
    }

    return this.prisma.attendance.findMany({
      where,
      include: {
        student: {
          include: {
            membership: { include: { user: { include: { profile: true } } } },
          },
        },
        assignment: {
          include: {
            classroom: true,
            subject: true,
            teacher: {
              include: { membership: { include: { user: { include: { profile: true } } } } },
            },
          },
        },
      },
      orderBy: { date: 'desc' },
      take: 200,
    });
  }

  async updateSubject(schoolId: string, subjectId: string, data: { coefficient?: number; name?: string }) {
    const subject = await this.prisma.subject.findUnique({ where: { id: subjectId } });
    if (!subject || subject.schoolId !== schoolId) throw new BadRequestException('Subject not found');

    return this.prisma.subject.update({
      where: { id: subjectId },
      data,
    });
  }

  async getActivityTypes() {
    return {
      activityTypes: [
        'EXAM', 'QUIZ', 'EXERCISE', 'HOMEWORK', 'PROJECT', 'LAB', 'PRESENTATION','COURSE', 'OTHER'
      ]
    };
  }

  async toggleAdmissions(schoolId: string, isOpen: boolean, startDate?: string, endDate?: string) {
    return this.prisma.school.update({
      where: { id: schoolId },
      data: {
        isAdmissionsOpen: isOpen,
        admissionsStartDate: startDate ? new Date(startDate) : null,
        admissionsEndDate: endDate ? new Date(endDate) : null,
      },
    });
  }

  async getSchoolSettings(schoolId: string) {
    return this.prisma.school.findUnique({
      where: { id: schoolId },
      select: {
        isAdmissionsOpen: true,
        admissionsStartDate: true,
        admissionsEndDate: true,
      }
    });
  } 

  async previewDistribution(
    schoolId: string,
    levelId: string,
    academicYearId: string,
    strategy: DistributionStrategy = 'balanced_avg',
    requestedK?: number,
  ) {
    // 1. Fetch the REAL classrooms the Admin created (e.g., 3A, 3B, 3C, 3D)
    const classrooms = await this.prisma.classroom.findMany({
      where: { levelId, academicYearId, level: { schoolId } },
      orderBy: { name: 'asc' },
    });

    if (classrooms.length === 0) {
      throw new BadRequestException('Please create classrooms (e.g., 3A, 3B) for this level first.');
    }

    // 2. Fetch unassigned students for this level & academic year (including application info)
    const students = await this.prisma.student.findMany({
      where: {
        schoolId,
        levelId,
        enrollments: { none: { academicYearId } },
      },
      include: {
        application: true,
        membership: { include: { user: { include: { profile: true } } } },
      },
    });

    if (students.length === 0) {
      throw new BadRequestException('No unassigned students found for this level.');
    }

    const mappedStudents = students.map((student) => {
      const firstName = student.membership.user.profile?.firstName || '';
      const lastName = student.membership.user.profile?.lastName || '';
      return {
        id: student.id,
        studentNumber: student.studentNumber,
        firstName,
        lastName,
        name: `${firstName} ${lastName}`.trim(),
        gender: student.membership.user.profile?.gender || null,
        average: student.application?.previousYearAverage ?? 0,
        latitude: student.latitude ?? student.application?.latitude ?? null,
        longitude: student.longitude ?? student.application?.longitude ?? null,
        city: student.application?.city || null,
        address: student.application?.address || null,
      };
    });

    // Limit active classrooms if K-Means requests fewer clusters
    const targetCount =
      strategy === 'kmeans_geo' && requestedK
        ? Math.min(Math.max(1, requestedK), classrooms.length, mappedStudents.length)
        : classrooms.length;

    const activeClassrooms = classrooms.slice(0, targetCount);
    const classes = activeClassrooms.map((room) => ({
      classroomId: room.id,
      name: room.name,
      students: [] as typeof mappedStudents,
      centroid: null as { lat: number; lng: number } | null,
    }));

    const snakeDistribute = (list: typeof mappedStudents, startIndex = 0, startDir = 1) => {
      let idx = startIndex;
      let dir = startDir;
      for (const s of list) {
        classes[idx].students.push(s);
        if (classes.length === 1) continue;
        idx += dir;
        if (idx >= classes.length) {
          idx = classes.length - 1;
          dir = -1;
        } else if (idx < 0) {
          idx = 0;
          dir = 1;
        }
      }
      return { idx, dir };
    };

    if (strategy === 'tiered_avg') {
      // Good to Bad: top averages fill the first classes sequentially
      const sorted = [...mappedStudents].sort((a, b) => b.average - a.average);
      const baseSize = Math.floor(sorted.length / classes.length);
      const remainder = sorted.length % classes.length;
      let offset = 0;
      for (let i = 0; i < classes.length; i++) {
        const size = baseSize + (i < remainder ? 1 : 0);
        classes[i].students = sorted.slice(offset, offset + size);
        offset += size;
      }
    } else if (strategy === 'balanced_gender') {
      // Balance both gender and average across classes
      const males = mappedStudents
        .filter((s) => s.gender === 'MALE')
        .sort((a, b) => b.average - a.average);
      const females = mappedStudents
        .filter((s) => s.gender === 'FEMALE')
        .sort((a, b) => b.average - a.average);
      const others = mappedStudents
        .filter((s) => s.gender !== 'MALE' && s.gender !== 'FEMALE')
        .sort((a, b) => b.average - a.average);

      const cursor1 = snakeDistribute(males, 0, 1);
      const cursor2 = snakeDistribute(females, classes.length - 1, -1);
      void cursor1;
      snakeDistribute(others, cursor2.idx, cursor2.dir);
    } else if (strategy === 'alphabetical') {
      const sorted = [...mappedStudents].sort((a, b) =>
        `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`),
      );
      const baseSize = Math.floor(sorted.length / classes.length);
      const remainder = sorted.length % classes.length;
      let offset = 0;
      for (let i = 0; i < classes.length; i++) {
        const size = baseSize + (i < remainder ? 1 : 0);
        classes[i].students = sorted.slice(offset, offset + size);
        offset += size;
      }
    } else if (strategy === 'kmeans_geo') {
      this.distributeByKMeansGeo(mappedStudents, classes);
    } else {
      // Default: 'balanced_avg' (Snake Draft by Average)
      const sorted = [...mappedStudents].sort((a, b) => b.average - a.average);
      snakeDistribute(sorted, 0, 1);
    }

    // Calculate Stats per class
    return classes.map((cls) => {
      const totalAvg = cls.students.reduce((sum, s) => sum + s.average, 0);
      const avg = cls.students.length > 0 ? (totalAvg / cls.students.length).toFixed(2) : '0.00';
      const males = cls.students.filter((s) => s.gender === 'MALE').length;
      const females = cls.students.filter((s) => s.gender === 'FEMALE').length;

      const geoPts = cls.students.filter((s) => s.latitude !== null && s.longitude !== null);
      const centroid =
        cls.centroid ??
        (geoPts.length > 0
          ? {
              lat: geoPts.reduce((sum, s) => sum + s.latitude!, 0) / geoPts.length,
              lng: geoPts.reduce((sum, s) => sum + s.longitude!, 0) / geoPts.length,
            }
          : null);

      return {
        classroomId: cls.classroomId,
        name: cls.name,
        strategy,
        centroid,
        students: cls.students,
        stats: { avg, males, females, total: cls.students.length },
      };
    });
  }

  private distributeByKMeansGeo(
    students: Array<{
      id: string;
      studentNumber: string;
      firstName: string;
      lastName: string;
      name: string;
      gender: string | null;
      average: number;
      latitude: number | null;
      longitude: number | null;
      city: string | null;
      address: string | null;
    }>,
    classes: Array<{
      classroomId: string;
      name: string;
      students: any[];
      centroid: { lat: number; lng: number } | null;
    }>,
  ) {
    const geoStudents = students.filter((s) => s.latitude !== null && s.longitude !== null);
    const noGeoStudents = students.filter((s) => s.latitude === null || s.longitude === null);
    const k = classes.length;

    if (geoStudents.length === 0) {
      // Fallback evenly if no coordinates exist
      students.forEach((s, i) => classes[i % k].students.push(s));
      return;
    }

    const meanLat = geoStudents.reduce((acc, s) => acc + s.latitude!, 0) / geoStudents.length;
    const lngScale = Math.cos((meanLat * Math.PI) / 180);

    const distSq = (p: { lat: number; lng: number }, c: { lat: number; lng: number }) => {
      const dLat = p.lat - c.lat;
      const dLng = (p.lng - c.lng) * lngScale;
      return dLat * dLat + dLng * dLng;
    };

    const points = geoStudents.map((s) => ({ lat: s.latitude!, lng: s.longitude!, student: s }));

    let bestAssignments: number[] = [];
    let bestCentroids: { lat: number; lng: number }[] = [];
    let bestInertia = Infinity;

    // Run deterministic multi-start K-Means++ using evenly spaced initial seeds
    const numTrials = Math.min(points.length, 10);
    for (let trial = 0; trial < numTrials; trial++) {
      const firstIdx = Math.floor((trial * points.length) / numTrials);
      const centroids: { lat: number; lng: number }[] = [
        { lat: points[firstIdx].lat, lng: points[firstIdx].lng },
      ];

      // Farthest-point / K-Means++ deterministic selection for remaining centroids
      while (centroids.length < k && centroids.length < points.length) {
        let farthestIdx = 0;
        let maxMinDist = -1;
        for (let i = 0; i < points.length; i++) {
          let minD = Infinity;
          for (const c of centroids) {
            const d = distSq(points[i], c);
            if (d < minD) minD = d;
          }
          if (minD > maxMinDist) {
            maxMinDist = minD;
            farthestIdx = i;
          }
        }
        centroids.push({ lat: points[farthestIdx].lat, lng: points[farthestIdx].lng });
      }

      while (centroids.length < k) {
        centroids.push({ ...centroids[centroids.length % centroids.length] });
      }

      let assignments = new Array(points.length).fill(0);

      for (let iter = 0; iter < 50; iter++) {
        let changed = false;
        for (let i = 0; i < points.length; i++) {
          let bestCluster = 0;
          let minD = Infinity;
          for (let cIdx = 0; cIdx < k; cIdx++) {
            const d = distSq(points[i], centroids[cIdx]);
            if (d < minD) {
              minD = d;
              bestCluster = cIdx;
            }
          }
          if (assignments[i] !== bestCluster) {
            assignments[i] = bestCluster;
            changed = true;
          }
        }

        const sums = Array.from({ length: k }, () => ({ lat: 0, lng: 0, count: 0 }));
        for (let i = 0; i < points.length; i++) {
          const cluster = assignments[i];
          sums[cluster].lat += points[i].lat;
          sums[cluster].lng += points[i].lng;
          sums[cluster].count += 1;
        }

        for (let cIdx = 0; cIdx < k; cIdx++) {
          if (sums[cIdx].count > 0) {
            centroids[cIdx] = {
              lat: sums[cIdx].lat / sums[cIdx].count,
              lng: sums[cIdx].lng / sums[cIdx].count,
            };
          }
        }

        if (!changed) break;
      }

      let inertia = 0;
      for (let i = 0; i < points.length; i++) {
        inertia += distSq(points[i], centroids[assignments[i]]);
      }

      if (inertia < bestInertia) {
        bestInertia = inertia;
        bestAssignments = assignments;
        bestCentroids = centroids;
      }
    }

    // Order clusters spatially (north-to-south / west-to-east) so 3A..3D map consistently
    const clusterOrder = Array.from({ length: k }, (_, i) => i).sort((a, b) => {
      const ca = bestCentroids[a];
      const cb = bestCentroids[b];
      return cb.lat - ca.lat || ca.lng - cb.lng;
    });
    const clusterToClassIndex = new Map<number, number>();
    clusterOrder.forEach((clusterIdx, classIdx) => {
      clusterToClassIndex.set(clusterIdx, classIdx);
      classes[classIdx].centroid = bestCentroids[clusterIdx];
    });

    for (let i = 0; i < points.length; i++) {
      const targetIdx = clusterToClassIndex.get(bestAssignments[i]) ?? 0;
      classes[targetIdx].students.push(points[i].student);
    }

    // Place any students without GPS coordinates into the smallest classes
    for (const s of noGeoStudents) {
      let smallestIdx = 0;
      for (let i = 1; i < classes.length; i++) {
        if (classes[i].students.length < classes[smallestIdx].students.length) {
          smallestIdx = i;
        }
      }
      classes[smallestIdx].students.push(s);
    }
  }

  async applyDistribution(
    schoolId: string,
    academicYearId: string,
    assignments: Array<{ classroomId: string; studentIds: string[] }>,
  ) {
    if (!academicYearId || !Array.isArray(assignments) || assignments.length === 0) {
      throw new BadRequestException('academicYearId and assignments are required');
    }

    const academicYear = await this.prisma.academicYear.findUnique({
      where: { id: academicYearId },
    });
    if (!academicYear || academicYear.schoolId !== schoolId) {
      throw new BadRequestException('Academic year not found');
    }

    const classroomIds = assignments.map((a) => a.classroomId);
    const classrooms = await this.prisma.classroom.findMany({
      where: {
        id: { in: classroomIds },
        academicYearId,
        level: { schoolId },
      },
      select: { id: true },
    });
    const validClassroomIds = new Set(classrooms.map((c) => c.id));

    const allStudentIds = assignments.flatMap((a) => a.studentIds || []);
    const validStudents = await this.prisma.student.findMany({
      where: { id: { in: allStudentIds }, schoolId },
      select: { id: true },
    });
    const validStudentIds = new Set(validStudents.map((s) => s.id));

    const enrollmentsToCreate: Array<{
      studentId: string;
      classroomId: string;
      academicYearId: string;
      status: EnrollmentStatus;
    }> = [];

    for (const group of assignments) {
      if (!validClassroomIds.has(group.classroomId)) {
        throw new BadRequestException(`Invalid classroomId: ${group.classroomId}`);
      }
      for (const studentId of group.studentIds || []) {
        if (!validStudentIds.has(studentId)) {
          throw new BadRequestException(`Invalid studentId: ${studentId}`);
        }
        enrollmentsToCreate.push({
          studentId,
          classroomId: group.classroomId,
          academicYearId,
          status: EnrollmentStatus.ACTIVE,
        });
      }
    }

    if (enrollmentsToCreate.length === 0) {
      throw new BadRequestException('No valid student assignments provided');
    }

    const result = await this.prisma.$transaction(async (prisma) => {
      return prisma.enrollment.createMany({
        data: enrollmentsToCreate,
        skipDuplicates: true,
      });
    });

    return {
      message: `Successfully assigned ${result.count} student(s) to classrooms`,
      assignedCount: result.count,
    };
  }

  async unassignEnrollment(schoolId: string, enrollmentId: string) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      include: { student: true },
    });

    if (!enrollment || enrollment.student.schoolId !== schoolId) {
      throw new BadRequestException('Enrollment not found');
    }

    await this.prisma.enrollment.delete({ where: { id: enrollmentId } });

    return { message: 'Student sent back to unassigned list' };
  }

  async clearClassroomEnrollments(schoolId: string, classroomId: string) {
    const classroom = await this.prisma.classroom.findUnique({
      where: { id: classroomId },
      include: { level: true },
    });

    if (!classroom || classroom.level.schoolId !== schoolId) {
      throw new BadRequestException('Classroom not found');
    }

    const result = await this.prisma.enrollment.deleteMany({
      where: { classroomId },
    });

    return {
      message: `Sent ${result.count} student(s) from ${classroom.name} back to unassigned`,
      removedCount: result.count,
    };
  }

  async clearAllEnrollments(schoolId: string, levelId?: string) {
    const whereClause: any = {
      classroom: {
        level: {
          schoolId,
          ...(levelId && levelId !== 'all' ? { id: levelId } : {}),
        },
      },
    };

    const result = await this.prisma.enrollment.deleteMany({
      where: whereClause,
    });

    return {
      message: `Sent ${result.count} student(s) back to unassigned`,
      removedCount: result.count,
    };
  }

  async deleteClassroom(schoolId: string, classroomId: string) {
    const classroom = await this.prisma.classroom.findUnique({
      where: { id: classroomId },
      include: { level: true },
    });

    if (!classroom || classroom.level.schoolId !== schoolId) {
      throw new BadRequestException('Classroom not found');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const removedEnrollments = await tx.enrollment.deleteMany({
        where: { classroomId },
      });

      await tx.gradeRecord.deleteMany({
        where: { teachingAssignment: { classroomId } },
      });
      await tx.timetableEntry.deleteMany({ where: { classroomId } });
      await tx.teachingAssignment.deleteMany({ where: { classroomId } });
      await tx.announcement.deleteMany({ where: { classroomId } });
      await tx.conversation.updateMany({
        where: { classroomId },
        data: { classroomId: null },
      });

      await tx.classroom.delete({ where: { id: classroomId } });

      return { removedEnrollments: removedEnrollments.count };
    });

    return {
      message: `Deleted classroom ${classroom.name} and sent ${result.removedEnrollments} student(s) back to unassigned`,
      removedEnrollments: result.removedEnrollments,
    };
  }
}
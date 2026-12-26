import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AttendanceStatus } from '@prisma/client';

@Injectable()
export class TeacherService {
  constructor(private prisma: PrismaService) {}

  private normalizeDate(dateStr?: string): Date {
    const base = dateStr ? new Date(dateStr) : new Date();
    if (Number.isNaN(base.getTime())) {
      throw new BadRequestException('Invalid date');
    }
    return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()));
  }

  async getMyClasses(userId: string, schoolId: string) {
    const teacher = await this.prisma.teacher.findFirst({
      where: { membership: { userId, schoolId } },
      include: {
        department: true,
        membership: { include: { user: { include: { profile: true } } } },
        teachingAssignments: {
          include: {
            classroom: {
              include: {
                level: { include: { levelSubjects: true } },
                _count: { select: { enrollments: true } },
              },
            },
            subject: true,
          },
          orderBy: { classroom: { name: 'asc' } },
        },
        absences: {
          orderBy: { date: 'desc' },
          take: 10,
        },
      },
    });

    if (!teacher) throw new NotFoundException('Teacher profile not found');

    return {
      teacherId: teacher.id,
      teacherName: `${teacher.membership.user.profile?.firstName || ''} ${teacher.membership.user.profile?.lastName || ''}`.trim(),
      department: teacher.department?.name || 'Unassigned',
      departmentId: teacher.departmentId,
      absences: teacher.absences,
      classes: teacher.teachingAssignments.map((assignment) => {
        const levelSubj = assignment.classroom.level.levelSubjects.find(
          (ls) => ls.subjectId === assignment.subjectId,
        );
        return {
          assignmentId: assignment.id,
          classroomId: assignment.classroomId,
          classroomName: assignment.classroom.name,
          levelId: assignment.classroom.levelId,
          levelName: assignment.classroom.level.name,
          subjectId: assignment.subjectId,
          subjectName: assignment.subject.name,
          subjectCode: assignment.subject.code,
          coefficient: levelSubj?.coefficient ?? assignment.subject.coefficient,
          studentCount: assignment.classroom._count.enrollments,
        };
      }),
    };
  }

  async createPost(userId: string, schoolId: string, data: any) {
    const teacher = await this.prisma.teacher.findFirst({
      where: { membership: { userId, schoolId } },
      include: { membership: true },
    });
    if (!teacher) throw new BadRequestException('Teacher not found');

    const assignment = await this.prisma.teachingAssignment.findFirst({
      where: { id: data.teachingAssignmentId, teacherId: teacher.id },
      include: {
        classroom: {
          include: {
            enrollments: { include: { student: { include: { membership: true } } } },
          },
        },
      },
    });
    if (!assignment) {
      throw new BadRequestException('Teaching assignment not found or you do not have permission');
    }

    const isCourse = data.type === 'COURSE';
    const dueAt = isCourse ? null : data.dueAt ? new Date(data.dueAt) : null;
    const maxScore = isCourse ? null : data.maxScore !== undefined && data.maxScore !== null ? Number(data.maxScore) : 20;

    const post = await this.prisma.activity.create({
      data: {
        teachingAssignmentId: data.teachingAssignmentId,
        createdByMembershipId: teacher.membership.id,
        type: data.type,
        title: data.title,
        description: data.description,
        dueAt,
        maxScore,
        attachments: data.attachments || [],
        status: 'PUBLISHED',
      },
    });

    if (!isCourse && assignment.classroom.enrollments.length > 0) {
      await this.prisma.notification.createMany({
        data: assignment.classroom.enrollments.map((enrollment) => ({
          userId: enrollment.student.membership.userId,
          type: 'ASSIGNMENT',
          title: `New ${data.type} posted in ${assignment.classroom.name}`,
          content: data.title,
          referenceId: post.id,
          referenceType: 'ACTIVITY',
        })),
      });
    }

    return post;
  }

  async getClassFeed(userId: string, schoolId: string, teachingAssignmentId: string) {
    const assignment = await this.prisma.teachingAssignment.findFirst({
      where: { id: teachingAssignmentId, teacher: { membership: { userId, schoolId } } },
      include: {
        classroom: { include: { level: { include: { levelSubjects: true } } } },
        subject: true,
      },
    });
    if (!assignment) throw new BadRequestException('Assignment not found or you do not have permission');

    const posts = await this.prisma.activity.findMany({
      where: { teachingAssignmentId },
      orderBy: { createdAt: 'desc' },
      include: {
        submissions: {
          include: {
            student: {
              include: { membership: { include: { user: { include: { profile: true } } } } },
            },
          },
        },
      },
    });

    const levelSubj = assignment.classroom.level.levelSubjects.find(
      (ls) => ls.subjectId === assignment.subjectId,
    );

    return {
      assignment: {
        assignmentId: assignment.id,
        classroomId: assignment.classroomId,
        classroomName: assignment.classroom.name,
        levelName: assignment.classroom.level.name,
        subjectName: assignment.subject.name,
        subjectCode: assignment.subject.code,
        coefficient: levelSubj?.coefficient ?? assignment.subject.coefficient,
      },
      posts,
    };
  }

  private validateScore(score: number, maxScore: number | null) {
    const limit = maxScore ?? 20;
    const numeric = Number(score);
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > limit) {
      throw new BadRequestException(`Score must be between 0 and ${limit}`);
    }
    return numeric;
  }

  async gradeSubmission(userId: string, schoolId: string, data: any) {
    const teacher = await this.prisma.teacher.findFirst({
      where: { membership: { userId, schoolId } },
      include: { membership: true },
    });
    if (!teacher) throw new BadRequestException('Teacher not found');

    const activity = await this.prisma.activity.findUnique({
      where: { id: data.activityId },
      include: { teachingAssignment: true },
    });
    if (!activity || activity.teachingAssignment.teacherId !== teacher.id) {
      throw new BadRequestException('Activity not found or unauthorized');
    }

    if (activity.type === 'COURSE') {
      throw new BadRequestException('Courses cannot be graded.');
    }

    const numericScore = this.validateScore(data.score, activity.maxScore);

    return this.prisma.submission.upsert({
      where: { activityId_studentId: { activityId: data.activityId, studentId: data.studentId } },
      update: {
        score: numericScore,
        feedback: data.feedback ?? null,
        status: 'GRADED',
        gradedById: teacher.membership.id,
        gradedAt: new Date(),
      },
      create: {
        activityId: data.activityId,
        studentId: data.studentId,
        score: numericScore,
        feedback: data.feedback ?? null,
        status: 'GRADED',
        gradedById: teacher.membership.id,
        gradedAt: new Date(),
      },
    });
  }

  async getAssignmentStudents(userId: string, schoolId: string, assignmentId: string) {
    const assignment = await this.prisma.teachingAssignment.findFirst({
      where: { id: assignmentId, teacher: { membership: { userId, schoolId } } },
      include: {
        classroom: {
          include: {
            enrollments: {
              include: {
                student: {
                  include: { membership: { include: { user: { include: { profile: true } } } } },
                },
              },
            },
          },
        },
      },
    });

    if (!assignment) throw new BadRequestException('Assignment not found or you do not have permission');

    return assignment.classroom.enrollments.map((enrollment) => ({
      studentId: enrollment.student.id,
      studentNumber: enrollment.student.studentNumber,
      fullName: `${enrollment.student.membership.user.profile?.firstName || ''} ${enrollment.student.membership.user.profile?.lastName || ''}`.trim(),
      email: enrollment.student.membership.user.email,
    }));
  }

  async postExamGrades(userId: string, schoolId: string, data: any) {
    const teacher = await this.prisma.teacher.findFirst({
      where: { membership: { userId, schoolId } },
      include: { membership: true },
    });
    if (!teacher) throw new BadRequestException('Teacher not found');

    const activity = await this.prisma.activity.findUnique({
      where: { id: data.activityId },
      include: { teachingAssignment: true },
    });
    if (!activity || activity.teachingAssignment.teacherId !== teacher.id) {
      throw new BadRequestException('Activity not found or unauthorized');
    }
    if (activity.type === 'COURSE') {
      throw new BadRequestException('Courses cannot be graded.');
    }

    const submissions = data.grades.map((grade: any) => ({
      activityId: data.activityId,
      studentId: grade.studentId,
      score: this.validateScore(grade.score, activity.maxScore),
      feedback: grade.feedback || null,
      status: 'GRADED' as const,
      gradedById: teacher.membership.id,
      gradedAt: new Date(),
    }));

    return this.prisma.$transaction(
      submissions.map((sub: any) =>
        this.prisma.submission.upsert({
          where: { activityId_studentId: { activityId: sub.activityId, studentId: sub.studentId } },
          update: {
            score: sub.score,
            feedback: sub.feedback,
            status: 'GRADED',
            gradedById: sub.gradedById,
            gradedAt: sub.gradedAt,
          },
          create: sub,
        }),
      ),
    );
  }

  async getAssignmentAttendance(userId: string, schoolId: string, assignmentId: string, dateStr?: string) {
    const assignment = await this.prisma.teachingAssignment.findFirst({
      where: { id: assignmentId, teacher: { membership: { userId, schoolId } } },
      include: {
        classroom: {
          include: {
            enrollments: {
              include: {
                student: {
                  include: { membership: { include: { user: { include: { profile: true } } } } },
                },
              },
            },
          },
        },
      },
    });
    if (!assignment) throw new BadRequestException('Assignment not found or you do not have permission');

    const targetDate = this.normalizeDate(dateStr);

    const [dayRecords, allHistory] = await Promise.all([
      this.prisma.attendance.findMany({
        where: { assignmentId, date: targetDate },
      }),
      this.prisma.attendance.findMany({
        where: { assignmentId },
        select: { studentId: true, status: true },
      }),
    ]);

    const dayMap = new Map(dayRecords.map((r) => [r.studentId, r]));
    const summaryMap = new Map<string, { present: number; absent: number; late: number; excused: number }>();

    for (const h of allHistory) {
      if (!summaryMap.has(h.studentId)) {
        summaryMap.set(h.studentId, { present: 0, absent: 0, late: 0, excused: 0 });
      }
      const bucket = summaryMap.get(h.studentId)!;
      if (h.status === 'PRESENT') bucket.present++;
      else if (h.status === 'ABSENT') bucket.absent++;
      else if (h.status === 'LATE') bucket.late++;
      else if (h.status === 'EXCUSED') bucket.excused++;
    }

    return {
      date: targetDate.toISOString().split('T')[0],
      students: assignment.classroom.enrollments.map((enr) => {
        const rec = dayMap.get(enr.student.id);
        return {
          studentId: enr.student.id,
          studentNumber: enr.student.studentNumber,
          fullName: `${enr.student.membership.user.profile?.firstName || ''} ${enr.student.membership.user.profile?.lastName || ''}`.trim(),
          status: rec?.status || 'PRESENT',
          notes: rec?.notes || '',
          recorded: !!rec,
          summary: summaryMap.get(enr.student.id) || { present: 0, absent: 0, late: 0, excused: 0 },
        };
      }),
    };
  }

  async saveAssignmentAttendance(
    userId: string,
    schoolId: string,
    assignmentId: string,
    data: { date: string; records: Array<{ studentId: string; status: AttendanceStatus; notes?: string }> },
  ) {
    const teacher = await this.prisma.teacher.findFirst({
      where: { membership: { userId, schoolId } },
      include: { membership: true },
    });
    if (!teacher) throw new BadRequestException('Teacher not found');

    const assignment = await this.prisma.teachingAssignment.findFirst({
      where: { id: assignmentId, teacherId: teacher.id },
      include: {
        subject: true,
        classroom: {
          include: {
            enrollments: { include: { student: { include: { membership: true } } } },
          },
        },
      },
    });
    if (!assignment) throw new BadRequestException('Assignment not found or unauthorized');

    const targetDate = this.normalizeDate(data.date);
    const enrolledStudents = new Map(
      assignment.classroom.enrollments.map((e) => [e.student.id, e.student.membership.userId]),
    );

    const validRecords = (data.records || []).filter((r) => enrolledStudents.has(r.studentId));
    if (validRecords.length === 0) {
      throw new BadRequestException('No valid student attendance records provided');
    }

    await this.prisma.$transaction(
      validRecords.map((rec) =>
        this.prisma.attendance.upsert({
          where: {
            studentId_assignmentId_date: {
              studentId: rec.studentId,
              assignmentId,
              date: targetDate,
            },
          },
          update: {
            status: rec.status,
            notes: rec.notes || null,
            recordedById: teacher.membership.id,
          },
          create: {
            studentId: rec.studentId,
            assignmentId,
            date: targetDate,
            status: rec.status,
            notes: rec.notes || null,
            recordedById: teacher.membership.id,
          },
        }),
      ),
    );

    const notifyRecords = validRecords.filter((r) => r.status === 'ABSENT' || r.status === 'LATE');
    if (notifyRecords.length > 0) {
      const dateLabel = targetDate.toISOString().split('T')[0];
      await this.prisma.notification.createMany({
        data: notifyRecords.map((rec) => ({
          userId: enrolledStudents.get(rec.studentId)!,
          type: 'ATTENDANCE',
          title: `Marked ${rec.status} in ${assignment.subject.name}`,
          content: `Date: ${dateLabel}${rec.notes ? ` — ${rec.notes}` : ''}`,
          referenceId: assignmentId,
          referenceType: 'ATTENDANCE',
        })),
      });
    }

    return { message: `Saved attendance for ${validRecords.length} student(s)`, date: targetDate.toISOString().split('T')[0] };
  }

  async getMyAbsences(userId: string, schoolId: string) {
    const teacher = await this.prisma.teacher.findFirst({
      where: { membership: { userId, schoolId } },
    });
    if (!teacher) throw new NotFoundException('Teacher profile not found');

    return this.prisma.teacherAbsence.findMany({
      where: { teacherId: teacher.id },
      orderBy: { date: 'desc' },
    });
  }
}

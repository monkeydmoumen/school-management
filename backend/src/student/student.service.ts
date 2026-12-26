import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class StudentService {
  constructor(private prisma: PrismaService) {}

  async getMyDashboard(userId: string, schoolId: string) {
    const student = await this.prisma.student.findFirst({
      where: { membership: { userId, schoolId } },
      include: {
        membership: { include: { user: { include: { profile: true } } } },
        enrollments: {
          where: { status: 'ACTIVE' },
          include: {
            classroom: {
              include: {
                level: {
                  include: { levelSubjects: true },
                },
                teachingAssignments: {
                  include: {
                    subject: { include: { department: true } },
                    teacher: {
                      include: {
                        membership: { include: { user: { include: { profile: true } } } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        attendance: {
          select: { status: true },
        },
      },
    });

    if (!student) throw new NotFoundException('Student profile not found');

    const activeEnrollment = student.enrollments[0];
    if (!activeEnrollment) return { message: 'You are not enrolled in a class yet.', subjects: [] };

    const classroom = activeEnrollment.classroom;
    const levelCoeffMap = new Map(
      classroom.level.levelSubjects.map((ls) => [ls.subjectId, ls.coefficient]),
    );

    const teacherIds = Array.from(new Set(classroom.teachingAssignments.map((a) => a.teacherId)));
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const teacherAbsences =
      teacherIds.length > 0
        ? await this.prisma.teacherAbsence.findMany({
            where: {
              schoolId,
              teacherId: { in: teacherIds },
              OR: [
                { endDate: null, date: { gte: startOfToday } },
                { endDate: { gte: startOfToday } },
              ],
            },
            include: {
              teacher: {
                include: {
                  department: true,
                  membership: { include: { user: { include: { profile: true } } } },
                },
              },
            },
            orderBy: { date: 'asc' },
          })
        : [];

    const attendanceSummary = { present: 0, absent: 0, late: 0, excused: 0 };
    for (const att of student.attendance) {
      if (att.status === 'PRESENT') attendanceSummary.present++;
      else if (att.status === 'ABSENT') attendanceSummary.absent++;
      else if (att.status === 'LATE') attendanceSummary.late++;
      else if (att.status === 'EXCUSED') attendanceSummary.excused++;
    }

    return {
      studentId: student.id,
      studentName: `${student.membership.user.profile?.firstName || ''} ${student.membership.user.profile?.lastName || ''}`.trim(),
      studentNumber: student.studentNumber,
      classroomId: classroom.id,
      classroomName: classroom.name,
      levelId: classroom.levelId,
      levelName: classroom.level.name,
      attendanceSummary,
      teacherAbsences: teacherAbsences.map((ab) => ({
        id: ab.id,
        teacherName: `${ab.teacher.membership.user.profile?.firstName || ''} ${ab.teacher.membership.user.profile?.lastName || ''}`.trim(),
        departmentName: ab.teacher.department?.name || null,
        date: ab.date,
        endDate: ab.endDate,
        status: ab.status,
        reason: ab.reason,
      })),
      subjects: classroom.teachingAssignments.map((assignment) => ({
        assignmentId: assignment.id,
        subjectId: assignment.subjectId,
        subjectName: assignment.subject.name,
        subjectCode: assignment.subject.code,
        coefficient: levelCoeffMap.get(assignment.subjectId) ?? assignment.subject.coefficient,
        departmentId: assignment.subject.departmentId,
        departmentName: assignment.subject.department?.name || null,
        teacherId: assignment.teacherId,
        teacherName: `${assignment.teacher.membership.user.profile?.firstName || ''} ${assignment.teacher.membership.user.profile?.lastName || ''}`.trim(),
      })),
    };
  }

  async getSubjectFeed(userId: string, schoolId: string, teachingAssignmentId: string) {
    const student = await this.prisma.student.findFirst({
      where: { membership: { userId, schoolId } },
      include: { enrollments: { where: { status: 'ACTIVE' } } },
    });
    if (!student) throw new NotFoundException('Student not found');

    const posts = await this.prisma.activity.findMany({
      where: { teachingAssignmentId },
      orderBy: { createdAt: 'desc' },
      include: {
        submissions: { where: { studentId: student.id } },
      },
    });

    return posts.map((post) => ({
      id: post.id,
      title: post.title,
      description: post.description,
      type: post.type,
      maxScore: post.maxScore ?? 20,
      dueAt: post.dueAt,
      createdAt: post.createdAt,
      attachments: post.attachments,
      mySubmission: post.submissions[0] || null,
    }));
  }

  async submitAssignment(userId: string, schoolId: string, data: any) {
    const student = await this.prisma.student.findFirst({
      where: { membership: { userId, schoolId } },
    });
    if (!student) throw new NotFoundException('Student not found');

    const activity = await this.prisma.activity.findUnique({
      where: { id: data.activityId },
    });
    if (!activity) throw new NotFoundException('Activity not found');

    if (activity.type === 'COURSE') {
      throw new BadRequestException('Courses do not require submissions.');
    }

    if (activity.type === 'EXAM') {
      throw new BadRequestException('Exams cannot be submitted online. They are graded by the teacher.');
    }

    return this.prisma.submission.upsert({
      where: { activityId_studentId: { activityId: data.activityId, studentId: student.id } },
      update: {
        content: data.content || '',
        attachments: data.attachments || [],
        submittedAt: new Date(),
        status: 'SUBMITTED',
      },
      create: {
        activityId: data.activityId,
        studentId: student.id,
        content: data.content || '',
        attachments: data.attachments || [],
        submittedAt: new Date(),
        status: 'SUBMITTED',
      },
    });
  }

  async getReportCard(userId: string, schoolId: string) {
    const student = await this.prisma.student.findFirst({
      where: { membership: { userId, schoolId } },
      include: {
        enrollments: {
          where: { status: 'ACTIVE' },
          include: {
            classroom: {
              include: {
                level: { include: { levelSubjects: true } },
              },
            },
          },
        },
      },
    });
    if (!student) throw new NotFoundException('Student not found');

    const activeLevel = student.enrollments[0]?.classroom?.level;
    const levelCoeffMap = new Map(
      (activeLevel?.levelSubjects || []).map((ls) => [ls.subjectId, ls.coefficient]),
    );

    const submissions = await this.prisma.submission.findMany({
      where: { studentId: student.id, status: 'GRADED' },
      include: {
        activity: {
          include: { teachingAssignment: { include: { subject: true } } },
        },
      },
    });

    const subjectsGrades: Record<
      string,
      {
        subjectId: string;
        subjectCode: string;
        totalNormalized: number;
        count: number;
        coeff: number;
        average: string;
        items: Array<{ title: string; type: string; score: number; maxScore: number }>;
      }
    > = {};

    for (const sub of submissions) {
      if (sub.score === null || sub.activity.type === 'COURSE') continue;
      const subject = sub.activity.teachingAssignment.subject;
      const coeff = levelCoeffMap.get(subject.id) ?? subject.coefficient;
      const maxScore = sub.activity.maxScore ?? 20;
      const normalizedScore = maxScore > 0 ? (sub.score / maxScore) * 20 : sub.score;

      if (!subjectsGrades[subject.name]) {
        subjectsGrades[subject.name] = {
          subjectId: subject.id,
          subjectCode: subject.code,
          totalNormalized: 0,
          count: 0,
          coeff,
          average: '0.00',
          items: [],
        };
      }

      subjectsGrades[subject.name].totalNormalized += normalizedScore;
      subjectsGrades[subject.name].count += 1;
      subjectsGrades[subject.name].items.push({
        title: sub.activity.title,
        type: sub.activity.type,
        score: sub.score,
        maxScore,
      });
    }

    let totalPoints = 0;
    let totalCoefficients = 0;

    for (const entry of Object.values(subjectsGrades)) {
      const subjAvg = entry.count > 0 ? entry.totalNormalized / entry.count : 0;
      entry.average = subjAvg.toFixed(2);
      totalPoints += subjAvg * entry.coeff;
      totalCoefficients += entry.coeff;
    }

    const average = totalCoefficients > 0 ? totalPoints / totalCoefficients : 0;

    return {
      studentNumber: student.studentNumber,
      levelName: activeLevel?.name || null,
      totalSubjectsGraded: Object.keys(subjectsGrades).length,
      totalCoefficients,
      generalAverage: average.toFixed(2),
      subjectBreakdown: subjectsGrades,
    };
  }

  async getMyAttendance(userId: string, schoolId: string) {
    const student = await this.prisma.student.findFirst({
      where: { membership: { userId, schoolId } },
    });
    if (!student) throw new NotFoundException('Student not found');

    const records = await this.prisma.attendance.findMany({
      where: { studentId: student.id },
      include: {
        assignment: {
          include: {
            subject: true,
            teacher: {
              include: { membership: { include: { user: { include: { profile: true } } } } },
            },
          },
        },
      },
      orderBy: { date: 'desc' },
    });

    const summary = { present: 0, absent: 0, late: 0, excused: 0 };
    for (const r of records) {
      if (r.status === 'PRESENT') summary.present++;
      else if (r.status === 'ABSENT') summary.absent++;
      else if (r.status === 'LATE') summary.late++;
      else if (r.status === 'EXCUSED') summary.excused++;
    }

    return {
      summary,
      records: records.map((r) => ({
        id: r.id,
        date: r.date,
        status: r.status,
        notes: r.notes,
        subjectName: r.assignment.subject.name,
        subjectCode: r.assignment.subject.code,
        teacherName: `${r.assignment.teacher.membership.user.profile?.firstName || ''} ${r.assignment.teacher.membership.user.profile?.lastName || ''}`.trim(),
      })),
    };
  }
}

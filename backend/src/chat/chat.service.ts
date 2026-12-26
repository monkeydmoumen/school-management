import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ChatService {
  constructor(private prisma: PrismaService) {}

  private async getMembership(userId: string, schoolId: string) {
    const membership = await this.prisma.schoolMembership.findUnique({
      where: { userId_schoolId: { userId, schoolId } },
      include: {
        user: { include: { profile: true } },
        student: {
          include: {
            enrollments: {
              where: { status: 'ACTIVE' },
              include: {
                classroom: {
                  include: {
                    level: {
                      include: {
                        levelSubjects: { include: { subject: { include: { department: true } } } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        teacher: {
          include: {
            department: true,
            teachingAssignments: {
              include: {
                classroom: true,
                subject: { include: { department: true } },
              },
            },
          },
        },
      },
    });
    if (!membership) throw new ForbiddenException('Not a member of this school');
    return membership;
  }

  private async ensureNamedSchoolGroup(schoolId: string, title: string) {
    const existing = await this.prisma.conversation.findFirst({
      where: { schoolId, type: 'GROUP', title, classroomId: null, departmentId: null },
    });
    if (existing) return existing;

    return this.prisma.conversation.create({
      data: { schoolId, type: 'GROUP', title },
    });
  }

  private async ensureDepartmentChat(schoolId: string, departmentId: string, departmentName: string) {
    const existing = await this.prisma.conversation.findFirst({
      where: { schoolId, type: 'GROUP', departmentId },
    });
    if (existing) return existing;

    return this.prisma.conversation.create({
      data: {
        schoolId,
        type: 'GROUP',
        departmentId,
        title: `${departmentName}`,
      },
    });
  }

  async createClassChat(classroomId: string, schoolId: string, userId?: string) {
    const classroom = await this.prisma.classroom.findUnique({
      where: { id: classroomId },
      include: { level: true },
    });
    if (!classroom || classroom.level.schoolId !== schoolId) {
      throw new NotFoundException('Classroom not found');
    }

    if (userId) {
      const membership = await this.getMembership(userId, schoolId);
      const isAdmin = membership.role === 'ADMIN' || membership.role === 'SCHOOL_OWNER';
      const isTeacherOfClass = membership.teacher?.teachingAssignments.some(
        (a) => a.classroomId === classroomId,
      );
      const isStudentInClass = membership.student?.enrollments.some(
        (e) => e.classroomId === classroomId,
      );
      if (!isAdmin && !isTeacherOfClass && !isStudentInClass) {
        throw new ForbiddenException('You do not have access to this class chat');
      }
    }

    const existing = await this.prisma.conversation.findFirst({
      where: { classroomId, schoolId, type: 'CLASS' },
    });
    if (existing) return existing;

    return this.prisma.conversation.create({
      data: {
        schoolId,
        type: 'CLASS',
        classroomId,
        title: `Class ${classroom.name} Chat`,
      },
    });
  }

  private async canAccessConversation(membership: any, conversation: any): Promise<boolean> {
    if (!conversation || conversation.schoolId !== membership.schoolId) return false;
    const isAdmin = membership.role === 'ADMIN' || membership.role === 'SCHOOL_OWNER';
    if (isAdmin) return true;

    if (conversation.type === 'CLASS' && conversation.classroomId) {
      const teaches = membership.teacher?.teachingAssignments.some(
        (a: any) => a.classroomId === conversation.classroomId,
      );
      const enrolled = membership.student?.enrollments.some(
        (e: any) => e.classroomId === conversation.classroomId,
      );
      return Boolean(teaches || enrolled);
    }

    if (conversation.type === 'GROUP') {
      if (conversation.departmentId) {
        const teachesDept =
          membership.teacher?.departmentId === conversation.departmentId ||
          membership.teacher?.teachingAssignments.some(
            (a: any) => a.subject.departmentId === conversation.departmentId,
          );
        const studiesDept = membership.student?.enrollments.some((e: any) =>
          e.classroom.level.levelSubjects.some(
            (ls: any) => ls.subject.departmentId === conversation.departmentId,
          ),
        );
        return Boolean(teachesDept || studiesDept);
      }

      if (conversation.title === 'All School') return true;
      if (conversation.title === 'All Teachers') return membership.role === 'TEACHER';

      const isParticipant = await this.prisma.conversationParticipant.findUnique({
        where: {
          conversationId_membershipId: {
            conversationId: conversation.id,
            membershipId: membership.id,
          },
        },
      });
      return Boolean(isParticipant);
    }

    if (conversation.type === 'DIRECT') {
      const isParticipant = await this.prisma.conversationParticipant.findUnique({
        where: {
          conversationId_membershipId: {
            conversationId: conversation.id,
            membershipId: membership.id,
          },
        },
      });
      return Boolean(isParticipant);
    }

    return false;
  }

  async getMyConversations(userId: string, schoolId: string) {
    const membership = await this.getMembership(userId, schoolId);
    const isAdmin = membership.role === 'ADMIN' || membership.role === 'SCHOOL_OWNER';

    // Ensure baseline school channels exist
    const allSchoolConv = await this.ensureNamedSchoolGroup(schoolId, 'All School');
    const channelIds = new Set<string>([allSchoolConv.id]);

    if (isAdmin || membership.role === 'TEACHER') {
      const teachersConv = await this.ensureNamedSchoolGroup(schoolId, 'All Teachers');
      channelIds.add(teachersConv.id);
    }

    // Ensure class chats & department chats for this user's scope
    if (isAdmin) {
      const [classrooms, departments] = await Promise.all([
        this.prisma.classroom.findMany({
          where: { level: { schoolId } },
          orderBy: { name: 'asc' },
        }),
        this.prisma.department.findMany({
          where: { schoolId },
          orderBy: { name: 'asc' },
        }),
      ]);
      for (const cls of classrooms) {
        const c = await this.createClassChat(cls.id, schoolId);
        channelIds.add(c.id);
      }
      for (const dept of departments) {
        const d = await this.ensureDepartmentChat(schoolId, dept.id, dept.name);
        channelIds.add(d.id);
      }
    } else if (membership.role === 'TEACHER' && membership.teacher) {
      const taughtClassIds = Array.from(
        new Set(membership.teacher.teachingAssignments.map((a) => a.classroomId)),
      );
      for (const cid of taughtClassIds) {
        const c = await this.createClassChat(cid, schoolId);
        channelIds.add(c.id);
      }
      if (membership.teacher.department) {
        const d = await this.ensureDepartmentChat(
          schoolId,
          membership.teacher.department.id,
          membership.teacher.department.name,
        );
        channelIds.add(d.id);
      }
    } else if (membership.role === 'STUDENT' && membership.student) {
      for (const enr of membership.student.enrollments) {
        const c = await this.createClassChat(enr.classroomId, schoolId);
        channelIds.add(c.id);

        const depts = new Map<string, string>();
        for (const ls of enr.classroom.level.levelSubjects) {
          if (ls.subject.department) {
            depts.set(ls.subject.department.id, ls.subject.department.name);
          }
        }
        for (const [deptId, deptName] of depts.entries()) {
          const d = await this.ensureDepartmentChat(schoolId, deptId, deptName);
          channelIds.add(d.id);
        }
      }
    }

    // Also include DIRECT or custom GROUP conversations where user is a participant
    const participations = await this.prisma.conversationParticipant.findMany({
      where: { membershipId: membership.id },
      select: { conversationId: true },
    });
    for (const p of participations) {
      channelIds.add(p.conversationId);
    }

    const conversations = await this.prisma.conversation.findMany({
      where: {
        id: { in: Array.from(channelIds) },
        schoolId,
        isArchived: false,
      },
      include: {
        classroom: { include: { level: true } },
        department: true,
        participants: {
          include: {
            membership: {
              include: { user: { include: { profile: true } } },
            },
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { senderUser: { include: { profile: true } } },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return conversations.map((conv) => {
      let category: 'SCHOOL' | 'TEACHERS' | 'CLASS' | 'DEPARTMENT' | 'DIRECT' | 'GROUP' = 'GROUP';
      let displayTitle = conv.title || 'Conversation';

      if (conv.type === 'CLASS') {
        category = 'CLASS';
        displayTitle = conv.classroom ? `Class ${conv.classroom.name}` : displayTitle;
      } else if (conv.type === 'DIRECT') {
        category = 'DIRECT';
        const other = conv.participants.find((p) => p.membershipId !== membership.id);
        if (other) {
          const p = other.membership.user.profile;
          displayTitle = `${p?.firstName || ''} ${p?.lastName || ''}`.trim() || other.membership.user.email;
        }
      } else if (conv.departmentId) {
        category = 'DEPARTMENT';
        displayTitle = conv.department?.name || displayTitle;
      } else if (conv.title === 'All School') {
        category = 'SCHOOL';
      } else if (conv.title === 'All Teachers') {
        category = 'TEACHERS';
      }

      const lastMsg = conv.messages[0];
      return {
        id: conv.id,
        type: conv.type,
        category,
        title: displayTitle,
        classroomId: conv.classroomId,
        classroomName: conv.classroom?.name || null,
        levelName: conv.classroom?.level?.name || null,
        departmentId: conv.departmentId,
        lastMessage: lastMsg
          ? {
              content: lastMsg.content,
              createdAt: lastMsg.createdAt,
              senderName: `${lastMsg.senderUser.profile?.firstName || ''} ${lastMsg.senderUser.profile?.lastName || ''}`.trim(),
            }
          : null,
        participants: conv.participants.map((p) => ({
          membershipId: p.membershipId,
          role: p.membership.role,
          name: `${p.membership.user.profile?.firstName || ''} ${p.membership.user.profile?.lastName || ''}`.trim(),
        })),
      };
    });
  }

  async startDirectChat(userId: string, schoolId: string, targetMembershipId: string) {
    const me = await this.getMembership(userId, schoolId);
    if (me.id === targetMembershipId) {
      throw new BadRequestException('Cannot start a direct chat with yourself');
    }

    const target = await this.prisma.schoolMembership.findFirst({
      where: { id: targetMembershipId, schoolId },
      include: { user: { include: { profile: true } } },
    });
    if (!target) throw new NotFoundException('Target user not found in this school');

    const existing = await this.prisma.conversation.findFirst({
      where: {
        schoolId,
        type: 'DIRECT',
        AND: [
          { participants: { some: { membershipId: me.id } } },
          { participants: { some: { membershipId: target.id } } },
        ],
      },
    });
    if (existing) return existing;

    const targetName = `${target.user.profile?.firstName || ''} ${target.user.profile?.lastName || ''}`.trim() || target.user.email;

    return this.prisma.conversation.create({
      data: {
        schoolId,
        type: 'DIRECT',
        title: targetName,
        createdByMembershipId: me.id,
        participants: {
          create: [
            { membershipId: me.id, role: 'MEMBER' },
            { membershipId: target.id, role: 'MEMBER' },
          ],
        },
      },
    });
  }

  async createGroupChat(
    userId: string,
    schoolId: string,
    data: { title: string; membershipIds: string[] },
  ) {
    const me = await this.getMembership(userId, schoolId);
    if (me.role !== 'ADMIN' && me.role !== 'SCHOOL_OWNER') {
      throw new ForbiddenException('Only admins can create custom group chats');
    }

    const uniqueIds = Array.from(new Set([me.id, ...(data.membershipIds || [])]));
    const validMembers = await this.prisma.schoolMembership.findMany({
      where: { id: { in: uniqueIds }, schoolId },
      select: { id: true },
    });

    return this.prisma.conversation.create({
      data: {
        schoolId,
        type: 'GROUP',
        title: data.title,
        createdByMembershipId: me.id,
        participants: {
          create: validMembers.map((m) => ({
            membershipId: m.id,
            role: m.id === me.id ? 'ADMIN' : 'MEMBER',
          })),
        },
      },
    });
  }

  async getContacts(userId: string, schoolId: string) {
    const me = await this.getMembership(userId, schoolId);
    const isAdmin = me.role === 'ADMIN' || me.role === 'SCHOOL_OWNER';

    const members = await this.prisma.schoolMembership.findMany({
      where: {
        schoolId,
        id: { not: me.id },
        status: 'ACTIVE',
      },
      include: {
        user: { include: { profile: true } },
        teacher: {
          include: {
            department: true,
            teachingAssignments: { select: { classroomId: true } },
          },
        },
        student: {
          include: {
            enrollments: {
              where: { status: 'ACTIVE' },
              include: { classroom: true },
            },
          },
        },
      },
    });

    const myTaughtClassIds = new Set(
      (me.teacher?.teachingAssignments || []).map((a) => a.classroomId),
    );
    const myStudentClassIds = new Set(
      (me.student?.enrollments || []).map((e) => e.classroomId),
    );

    const visible = members.filter((m) => {
      if (isAdmin) return true;
      if (m.role === 'ADMIN' || m.role === 'SCHOOL_OWNER') return true;
      if (me.role === 'TEACHER') {
        if (m.role === 'TEACHER') return true;
        if (m.role === 'STUDENT' && m.student) {
          return m.student.enrollments.some((e) => myTaughtClassIds.has(e.classroomId));
        }
      }
      if (me.role === 'STUDENT') {
        if (m.role === 'TEACHER' && m.teacher) {
          return m.teacher.teachingAssignments.some((a) => myStudentClassIds.has(a.classroomId));
        }
        if (m.role === 'STUDENT' && m.student) {
          return m.student.enrollments.some((e) => myStudentClassIds.has(e.classroomId));
        }
      }
      return false;
    });

    return visible.map((m) => {
      let detail = m.role as string;
      if (m.role === 'TEACHER' && m.teacher?.department) {
        detail = m.teacher.department.name;
      } else if (m.role === 'STUDENT' && m.student) {
        const clsName = m.student.enrollments[0]?.classroom?.name;
        detail = clsName ? `Class ${clsName} · ${m.student.studentNumber}` : m.student.studentNumber;
      }
      return {
        membershipId: m.id,
        userId: m.userId,
        role: m.role,
        name: `${m.user.profile?.firstName || ''} ${m.user.profile?.lastName || ''}`.trim() || m.user.email,
        email: m.user.email,
        detail,
      };
    });
  }

  async sendMessage(userId: string, schoolId: string, conversationId: string, content: string) {
    if (!content || !content.trim()) {
      throw new BadRequestException('Message content cannot be empty');
    }

    const membership = await this.getMembership(userId, schoolId);
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    const allowed = await this.canAccessConversation(membership, conversation);
    if (!allowed) {
      throw new ForbiddenException('You do not have access to this conversation');
    }

    const message = await this.prisma.message.create({
      data: {
        conversationId,
        senderUserId: userId,
        senderMembershipId: membership.id,
        content: content.trim(),
        messageType: 'TEXT',
      },
      include: {
        senderUser: { include: { profile: true } },
        senderMembership: true,
      },
    });

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    return {
      ...message,
      senderRole: message.senderMembership.role,
      senderName: `${message.senderUser.profile?.firstName || ''} ${message.senderUser.profile?.lastName || ''}`.trim(),
    };
  }

  async getMessages(userId: string, schoolId: string, conversationId: string) {
    const membership = await this.getMembership(userId, schoolId);
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    const allowed = await this.canAccessConversation(membership, conversation);
    if (!allowed) {
      throw new ForbiddenException('You do not have access to this conversation');
    }

    const messages = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      include: {
        senderUser: { include: { profile: true } },
        senderMembership: true,
      },
    });

    return messages.map((m) => ({
      ...m,
      senderRole: m.senderMembership.role,
      senderName: `${m.senderUser.profile?.firstName || ''} ${m.senderUser.profile?.lastName || ''}`.trim(),
    }));
  }

  async getAnnouncements(userId: string, schoolId: string) {
    const membership = await this.getMembership(userId, schoolId);
    const isAdmin = membership.role === 'ADMIN' || membership.role === 'SCHOOL_OWNER';

    const announcements = await this.prisma.announcement.findMany({
      where: { schoolId, status: 'PUBLISHED' },
      include: {
        classroom: true,
        author: { include: { user: { include: { profile: true } } } },
      },
      orderBy: { publishedAt: 'desc' },
      take: 50,
    });

    const studentClassIds = new Set(
      (membership.student?.enrollments || []).map((e) => e.classroomId),
    );
    const teacherClassIds = new Set(
      (membership.teacher?.teachingAssignments || []).map((a) => a.classroomId),
    );

    const visible = announcements.filter((ann) => {
      if (isAdmin) return true;
      const meta = Array.isArray(ann.attachments) ? (ann.attachments[0] as any) : null;
      const target = meta?.target || (ann.classroomId ? 'CLASS' : 'ALL');

      if (target === 'TEACHERS') return membership.role === 'TEACHER';
      if (ann.classroomId) {
        return studentClassIds.has(ann.classroomId) || teacherClassIds.has(ann.classroomId);
      }
      return true;
    });

    return visible.map((ann) => {
      const meta = Array.isArray(ann.attachments) ? (ann.attachments[0] as any) : null;
      const target = meta?.target || (ann.classroomId ? 'CLASS' : 'ALL');
      return {
        id: ann.id,
        title: ann.title,
        content: ann.content,
        target,
        classroomId: ann.classroomId,
        classroomName: ann.classroom?.name || null,
        authorName: `${ann.author.user.profile?.firstName || ''} ${ann.author.user.profile?.lastName || ''}`.trim(),
        authorRole: ann.author.role,
        publishedAt: ann.publishedAt || ann.createdAt,
      };
    });
  }

  async createAnnouncement(
    userId: string,
    schoolId: string,
    data: { title: string; content: string; target?: 'ALL' | 'TEACHERS' | 'CLASS'; classroomId?: string },
  ) {
    const membership = await this.getMembership(userId, schoolId);
    const isAdmin = membership.role === 'ADMIN' || membership.role === 'SCHOOL_OWNER';
    const target = data.target || (data.classroomId ? 'CLASS' : 'ALL');

    if (!isAdmin) {
      if (membership.role === 'TEACHER' && target === 'CLASS' && data.classroomId) {
        const teaches = membership.teacher?.teachingAssignments.some(
          (a) => a.classroomId === data.classroomId,
        );
        if (!teaches) throw new ForbiddenException('You can only announce to classes you teach');
      } else {
        throw new ForbiddenException('Only admins can publish school-wide or teacher announcements');
      }
    }

    if (target === 'CLASS' && !data.classroomId) {
      throw new BadRequestException('classroomId is required for class announcements');
    }

    const announcement = await this.prisma.announcement.create({
      data: {
        schoolId,
        classroomId: target === 'CLASS' ? data.classroomId : null,
        authorId: membership.id,
        title: data.title.trim(),
        content: data.content.trim(),
        attachments: [{ target }],
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
      include: { classroom: true },
    });

    // Mirror announcement into the matching chat channel
    let channelId: string | null = null;
    if (target === 'ALL') {
      const ch = await this.ensureNamedSchoolGroup(schoolId, 'All School');
      channelId = ch.id;
    } else if (target === 'TEACHERS') {
      const ch = await this.ensureNamedSchoolGroup(schoolId, 'All Teachers');
      channelId = ch.id;
    } else if (target === 'CLASS' && data.classroomId) {
      const ch = await this.createClassChat(data.classroomId, schoolId);
      channelId = ch.id;
    }

    if (channelId) {
      await this.prisma.message.create({
        data: {
          conversationId: channelId,
          senderUserId: userId,
          senderMembershipId: membership.id,
          content: `📢 ${announcement.title}: ${announcement.content}`,
          messageType: 'SYSTEM',
        },
      });
    }

    return announcement;
  }
}

import { Controller, Get, Post, Body, Param, UseGuards, Req, BadRequestException } from '@nestjs/common';
import { ChatService } from './chat.service';
import { AuthenticatedGuard } from '../auth/guards/authenticated.guard';

@Controller('chat')
@UseGuards(AuthenticatedGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('conversations')
  async getMyConversations(@Req() req: any) {
    return this.chatService.getMyConversations(req.user.sub, req.user.schoolId);
  }

  @Get('contacts')
  async getContacts(@Req() req: any) {
    return this.chatService.getContacts(req.user.sub, req.user.schoolId);
  }

  @Post('class/:classroomId')
  async createClassChat(@Param('classroomId') classroomId: string, @Req() req: any) {
    return this.chatService.createClassChat(classroomId, req.user.schoolId, req.user.sub);
  }

  @Post('direct')
  async startDirectChat(@Body() body: { targetMembershipId: string }, @Req() req: any) {
    if (!body.targetMembershipId) {
      throw new BadRequestException('targetMembershipId is required');
    }
    return this.chatService.startDirectChat(req.user.sub, req.user.schoolId, body.targetMembershipId);
  }

  @Post('group')
  async createGroupChat(@Body() body: { title: string; membershipIds: string[] }, @Req() req: any) {
    if (!body.title) {
      throw new BadRequestException('title is required');
    }
    return this.chatService.createGroupChat(req.user.sub, req.user.schoolId, body);
  }

  @Post('message')
  async sendMessage(@Body() body: { conversationId: string; content: string }, @Req() req: any) {
    if (!body.conversationId || !body.content) {
      throw new BadRequestException('conversationId and content are required');
    }
    return this.chatService.sendMessage(req.user.sub, req.user.schoolId, body.conversationId, body.content);
  }

  @Get('messages/:conversationId')
  async getMessages(@Param('conversationId') conversationId: string, @Req() req: any) {
    return this.chatService.getMessages(req.user.sub, req.user.schoolId, conversationId);
  }

  @Get('announcements')
  async getAnnouncements(@Req() req: any) {
    return this.chatService.getAnnouncements(req.user.sub, req.user.schoolId);
  }

  @Post('announcements')
  async createAnnouncement(
    @Body() body: { title: string; content: string; target?: 'ALL' | 'TEACHERS' | 'CLASS'; classroomId?: string },
    @Req() req: any,
  ) {
    if (!body.title || !body.content) {
      throw new BadRequestException('title and content are required');
    }
    return this.chatService.createAnnouncement(req.user.sub, req.user.schoolId, body);
  }
}

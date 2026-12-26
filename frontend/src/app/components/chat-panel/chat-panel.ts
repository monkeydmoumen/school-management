import { Component, Input, OnInit, OnChanges, OnDestroy, SimpleChanges, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../services/auth';

@Component({
  selector: 'app-chat-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './chat-panel.html',
  styleUrls: ['./chat-panel.css'],
})
export class ChatPanelComponent implements OnInit, OnChanges, OnDestroy {
  @Input() mode: 'full' | 'embedded' = 'full';
  @Input() classroomId: string | null = null;
  @Input() title = 'Class Group Chat';
  @Input() allowAnnouncements = false;

  conversations: any[] = [];
  contacts: any[] = [];
  announcements: any[] = [];
  classrooms: any[] = [];

  activeConversation: any = null;
  messages: any[] = [];
  newMessage = '';
  searchQuery = '';

  isLoading = true;
  isSending = false;
  showNewDirectModal = false;
  showAnnouncementModal = false;
  activeSection: 'chat' | 'announcements' = 'chat';

  // Announcement form
  annTitle = '';
  annContent = '';
  annTarget: 'ALL' | 'TEACHERS' | 'CLASS' = 'ALL';
  annClassroomId = '';
  annSaving = false;
  annFeedback = '';

  currentUserId: string | null = null;
  currentRole: string | null = null;

  private pollTimer: any = null;
  private apiUrl = 'http://localhost:3000/api/chat';

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.currentUserId = this.authService.getUserId();
    this.currentRole = this.authService.getUserRole();
    this.initChat();
    this.pollTimer = setInterval(() => {
      if (this.activeConversation?.id) {
        this.loadMessages(this.activeConversation.id, false);
      }
    }, 5000);
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['classroomId'] && !changes['classroomId'].firstChange) {
      this.initChat();
    }
  }

  ngOnDestroy() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private getHeaders() {
    return new HttpHeaders().set('Authorization', `Bearer ${this.authService.getToken()}`);
  }

  initChat() {
    this.isLoading = true;
    if (this.mode === 'embedded' && this.classroomId) {
      this.http
        .post(`${this.apiUrl}/class/${this.classroomId}`, {}, { headers: this.getHeaders() })
        .subscribe({
          next: (conv: any) => {
            this.activeConversation = conv;
            this.loadMessages(conv.id, true);
          },
          error: () => {
            this.isLoading = false;
            this.cdr.detectChanges();
          },
        });
      return;
    }

    this.loadFullHub();
  }

  loadFullHub() {
    const headers = this.getHeaders();
    this.http.get(`${this.apiUrl}/conversations`, { headers }).subscribe({
      next: (convs: any) => {
        this.conversations = convs || [];
        if (this.conversations.length > 0) {
          const prevId = this.activeConversation?.id;
          const match = this.conversations.find((c) => c.id === prevId);
          const preferred =
            match ||
            (this.classroomId
              ? this.conversations.find((c) => c.classroomId === this.classroomId)
              : null) ||
            this.conversations[0];
          this.selectConversation(preferred);
        } else {
          this.isLoading = false;
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      },
    });

    this.http.get(`${this.apiUrl}/announcements`, { headers }).subscribe({
      next: (anns: any) => {
        this.announcements = anns || [];
        this.cdr.detectChanges();
      },
    });

    if (this.allowAnnouncements && (this.currentRole === 'ADMIN' || this.currentRole === 'SCHOOL_OWNER')) {
      this.http.get('http://localhost:3000/api/admin/classrooms', { headers }).subscribe({
        next: (rooms: any) => {
          this.classrooms = rooms || [];
          if (this.classrooms.length > 0 && !this.annClassroomId) {
            this.annClassroomId = this.classrooms[0].id;
          }
          this.cdr.detectChanges();
        },
      });
    }
  }

  selectConversation(conv: any) {
    this.activeSection = 'chat';
    this.activeConversation = conv;
    this.loadMessages(conv.id, true);
  }

  loadMessages(conversationId: string, stopLoading = false) {
    this.http
      .get(`${this.apiUrl}/messages/${conversationId}`, { headers: this.getHeaders() })
      .subscribe({
        next: (msgs: any) => {
          this.messages = msgs || [];
          if (stopLoading) this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          if (stopLoading) this.isLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  sendMessage() {
    if (!this.newMessage.trim() || !this.activeConversation?.id || this.isSending) return;
    this.isSending = true;
    const text = this.newMessage.trim();
    this.newMessage = '';

    this.http
      .post(
        `${this.apiUrl}/message`,
        { conversationId: this.activeConversation.id, content: text },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: (msg: any) => {
          this.messages = [...this.messages, msg];
          this.isSending = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.newMessage = text;
          this.isSending = false;
          this.cdr.detectChanges();
        },
      });
  }

  openNewDirectModal() {
    this.showNewDirectModal = true;
    this.http.get(`${this.apiUrl}/contacts`, { headers: this.getHeaders() }).subscribe({
      next: (res: any) => {
        this.contacts = res || [];
        this.cdr.detectChanges();
      },
    });
  }

  startDirect(contact: any) {
    this.http
      .post(
        `${this.apiUrl}/direct`,
        { targetMembershipId: contact.membershipId },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: (conv: any) => {
          this.showNewDirectModal = false;
          this.activeConversation = conv;
          this.loadFullHub();
        },
      });
  }

  publishAnnouncement() {
    if (!this.annTitle.trim() || !this.annContent.trim() || this.annSaving) return;
    this.annSaving = true;
    this.annFeedback = '';

    const payload: any = {
      title: this.annTitle.trim(),
      content: this.annContent.trim(),
      target: this.annTarget,
    };
    if (this.annTarget === 'CLASS') {
      payload.classroomId = this.annClassroomId;
    }

    this.http
      .post(`${this.apiUrl}/announcements`, payload, { headers: this.getHeaders() })
      .subscribe({
        next: () => {
          this.annSaving = false;
          this.annTitle = '';
          this.annContent = '';
          this.showAnnouncementModal = false;
          this.annFeedback = 'Announcement published & sent to recipients!';
          this.loadFullHub();
          setTimeout(() => (this.annFeedback = ''), 4000);
        },
        error: () => {
          this.annSaving = false;
          this.cdr.detectChanges();
        },
      });
  }

  getFilteredConversations(category: string): any[] {
    const q = this.searchQuery.trim().toLowerCase();
    return this.conversations.filter((c) => {
      const catMatch =
        category === 'SCHOOL'
          ? c.category === 'SCHOOL' || c.category === 'TEACHERS'
          : c.category === category;
      if (!catMatch) return false;
      if (!q) return true;
      return (c.title || '').toLowerCase().includes(q);
    });
  }

  getFilteredContacts(): any[] {
    const q = this.searchQuery.trim().toLowerCase();
    if (!q) return this.contacts;
    return this.contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.detail || '').toLowerCase().includes(q) ||
        (c.role || '').toLowerCase().includes(q),
    );
  }
}

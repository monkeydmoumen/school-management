import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../services/auth';
import { PostFeedComponent } from './components/post-feed/post-feed';
import { StudentListComponent } from './components/student-list/student-list';
import { CreatePostModalComponent } from './components/create-post-modal/create-post-modal';
import { GradeModalComponent } from './components/grade-modal/grade-modal';
import { ChatPanelComponent } from '../../components/chat-panel/chat-panel';

@Component({
  selector: 'app-class-view',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    PostFeedComponent,
    StudentListComponent,
    CreatePostModalComponent,
    GradeModalComponent,
    ChatPanelComponent,
  ],
  templateUrl: './class-view.html',
  styleUrls: ['./class-view.css'],
})
export class ClassViewComponent implements OnInit {
  assignmentId = '';
  assignmentInfo: any = null;
  posts: any[] = [];
  students: any[] = [];
  isLoading = true;

  activeTab: 'feed' | 'attendance' | 'students' = 'feed';
  showModal = false;
  selectedPostToGrade: any = null;

  // Attendance state
  attendanceDate = new Date().toISOString().split('T')[0];
  attendanceRows: any[] = [];
  isAttendanceSaving = false;
  attendanceMessage = '';
  gradeError = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.assignmentId = this.route.snapshot.paramMap.get('assignmentId') || '';
    this.fetchData();
  }

  private getHeaders() {
    return new HttpHeaders().set('Authorization', `Bearer ${this.authService.getToken()}`);
  }

  fetchData() {
    const headers = this.getHeaders();
    const apiUrl = 'http://localhost:3000/api/teacher';

    this.http.get(`${apiUrl}/posts/${this.assignmentId}`, { headers }).subscribe({
      next: (res: any) => {
        if (Array.isArray(res)) {
          this.posts = res;
        } else {
          this.assignmentInfo = res.assignment || null;
          this.posts = res.posts || [];
        }

        this.http.get(`${apiUrl}/assignment/${this.assignmentId}/students`, { headers }).subscribe({
          next: (studentsRes: any) => {
            this.students = studentsRes || [];
            this.isLoading = false;
            this.loadAttendance();
            this.cdr.detectChanges();
          },
          error: () => {
            this.isLoading = false;
            this.cdr.detectChanges();
          },
        });
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      },
    });
  }

  loadAttendance() {
    const headers = this.getHeaders();
    this.http
      .get(
        `http://localhost:3000/api/teacher/assignment/${this.assignmentId}/attendance?date=${this.attendanceDate}`,
        { headers },
      )
      .subscribe({
        next: (res: any) => {
          this.attendanceRows = res.students || [];
          this.cdr.detectChanges();
        },
      });
  }

  markAllPresent() {
    for (const row of this.attendanceRows) {
      row.status = 'PRESENT';
    }
  }

  saveAttendance() {
    if (this.isAttendanceSaving) return;
    this.isAttendanceSaving = true;
    this.attendanceMessage = '';

    this.http
      .post(
        `http://localhost:3000/api/teacher/assignment/${this.assignmentId}/attendance`,
        {
          date: this.attendanceDate,
          records: this.attendanceRows.map((r) => ({
            studentId: r.studentId,
            status: r.status,
            notes: r.notes,
          })),
        },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: (res: any) => {
          this.isAttendanceSaving = false;
          this.attendanceMessage = res.message || 'Attendance saved!';
          this.loadAttendance();
          setTimeout(() => (this.attendanceMessage = ''), 4000);
        },
        error: () => {
          this.isAttendanceSaving = false;
          this.cdr.detectChanges();
        },
      });
  }

  goBack() {
    this.router.navigate(['/teacher']);
  }

  openModal() {
    this.showModal = true;
  }

  closeModal() {
    this.showModal = false;
  }

  handleNewPost(postData: any) {
    const payload = { ...postData, teachingAssignmentId: this.assignmentId };

    this.http.post('http://localhost:3000/api/teacher/posts', payload, { headers: this.getHeaders() }).subscribe({
      next: () => {
        this.showModal = false;
        this.fetchData();
      },
      error: (err) => console.error(err),
    });
  }

  handleGradeClick(post: any) {
    if (post.type === 'COURSE') return;
    this.gradeError = '';
    this.selectedPostToGrade = post;
  }

  closeGradeModal() {
    this.selectedPostToGrade = null;
  }

  handleSaveGrades(data: any) {
    this.gradeError = '';
    this.http
      .post('http://localhost:3000/api/teacher/grade-bulk', data, { headers: this.getHeaders() })
      .subscribe({
        next: () => {
          this.selectedPostToGrade = null;
          this.fetchData();
        },
        error: (err) => {
          this.gradeError = err.error?.message || 'Failed to save grades';
          this.cdr.detectChanges();
        },
      });
  }
}

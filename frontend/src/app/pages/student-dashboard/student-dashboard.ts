import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../services/auth';
import { StudentTopbarComponent } from './components/student-topbar/student-topbar';
import { SubjectCardComponent } from './components/subject-card/subject-card';
import { ChatPanelComponent } from '../../components/chat-panel/chat-panel';

@Component({
  selector: 'app-student-dashboard',
  standalone: true,
  imports: [CommonModule, StudentTopbarComponent, SubjectCardComponent, ChatPanelComponent],
  templateUrl: './student-dashboard.html',
  styleUrls: ['./student-dashboard.css'],
})
export class StudentDashboardComponent implements OnInit {
  studentName = '';
  studentNumber = '';
  classroomId = '';
  classroomName = '';
  levelName = '';
  subjects: any[] = [];
  teacherAbsences: any[] = [];
  attendanceSummary: any = { present: 0, absent: 0, late: 0, excused: 0 };

  reportCard: any = null;
  attendanceRecords: any[] = [];
  activeTab: 'subjects' | 'grades' | 'attendance' | 'chat' = 'subjects';
  isLoading = true;

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.fetchDashboard();
  }

  private getHeaders() {
    return new HttpHeaders().set('Authorization', `Bearer ${this.authService.getToken()}`);
  }

  fetchDashboard() {
    const headers = this.getHeaders();

    this.http.get('http://localhost:3000/api/student/my-dashboard', { headers }).subscribe({
      next: (response: any) => {
        this.studentName = response.studentName || '';
        this.studentNumber = response.studentNumber || '';
        this.classroomId = response.classroomId || '';
        this.classroomName = response.classroomName || '';
        this.levelName = response.levelName || '';
        this.subjects = response.subjects || [];
        this.teacherAbsences = response.teacherAbsences || [];
        this.attendanceSummary = response.attendanceSummary || { present: 0, absent: 0, late: 0, excused: 0 };
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error(err);
        this.isLoading = false;
        this.cdr.detectChanges();
      },
    });

    this.http.get('http://localhost:3000/api/student/report-card', { headers }).subscribe({
      next: (res: any) => {
        this.reportCard = res;
        this.cdr.detectChanges();
      },
    });

    this.http.get('http://localhost:3000/api/student/attendance', { headers }).subscribe({
      next: (res: any) => {
        this.attendanceRecords = res.records || [];
        if (res.summary) this.attendanceSummary = res.summary;
        this.cdr.detectChanges();
      },
    });
  }

  getReportCardEntries(): Array<{ name: string; data: any }> {
    if (!this.reportCard?.subjectBreakdown) return [];
    return Object.entries(this.reportCard.subjectBreakdown).map(([name, data]) => ({ name, data }));
  }
}

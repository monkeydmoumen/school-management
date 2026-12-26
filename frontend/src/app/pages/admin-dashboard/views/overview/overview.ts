import { Component, EventEmitter, OnInit, Output, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../../../services/auth';

@Component({
  selector: 'app-admin-overview',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './overview.html',
  styleUrls: ['./overview.css'],
})
export class AdminOverviewComponent implements OnInit {
  @Output() navigateTab = new EventEmitter<string>();

  overview: any = null;
  attendanceLog: any[] = [];
  teacherAbsences: any[] = [];
  classrooms: any[] = [];

  filterClassroomId = '';
  filterDate = '';
  isLoading = true;

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.loadAll();
  }

  private getHeaders() {
    return new HttpHeaders().set('Authorization', `Bearer ${this.authService.getToken()}`);
  }

  loadAll() {
    this.isLoading = true;
    const headers = this.getHeaders();

    this.http.get('http://localhost:3000/api/admin/overview', { headers }).subscribe({
      next: (res: any) => {
        this.overview = res;
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      },
    });

    this.http.get('http://localhost:3000/api/admin/classrooms', { headers }).subscribe({
      next: (res: any) => {
        this.classrooms = res || [];
        this.cdr.detectChanges();
      },
    });

    this.http.get('http://localhost:3000/api/admin/teacher-absences', { headers }).subscribe({
      next: (res: any) => {
        this.teacherAbsences = (res || []).slice(0, 6);
        this.cdr.detectChanges();
      },
    });

    this.loadAttendance();
  }

  loadAttendance() {
    const params: string[] = [];
    if (this.filterClassroomId) params.push(`classroomId=${this.filterClassroomId}`);
    if (this.filterDate) params.push(`date=${this.filterDate}`);
    const query = params.length > 0 ? `?${params.join('&')}` : '';

    this.http
      .get(`http://localhost:3000/api/admin/attendance${query}`, { headers: this.getHeaders() })
      .subscribe({
        next: (res: any) => {
          this.attendanceLog = (res || []).slice(0, 25);
          this.cdr.detectChanges();
        },
      });
  }

  goTo(tab: string) {
    this.navigateTab.emit(tab);
  }
}

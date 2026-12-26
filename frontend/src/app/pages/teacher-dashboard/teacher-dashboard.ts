import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../services/auth';
import { TopbarComponent } from './components/topbar/topbar';
import { ClassCardComponent } from './components/class-card/class-card';
import { ChatPanelComponent } from '../../components/chat-panel/chat-panel';

@Component({
  selector: 'app-teacher-dashboard',
  standalone: true,
  imports: [CommonModule, TopbarComponent, ClassCardComponent, ChatPanelComponent],
  templateUrl: './teacher-dashboard.html',
  styleUrls: ['./teacher-dashboard.css'],
})
export class TeacherDashboardComponent implements OnInit {
  teacherName = '';
  department = '';
  classes: any[] = [];
  absences: any[] = [];
  isLoading = true;
  activeTab: 'classes' | 'chat' = 'classes';

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.fetchClasses();
  }

  fetchClasses() {
    const token = this.authService.getToken();
    const headers = new HttpHeaders().set('Authorization', `Bearer ${token}`);

    this.http.get('http://localhost:3000/api/teacher/my-classes', { headers }).subscribe({
      next: (response: any) => {
        this.teacherName = response.teacherName;
        this.department = response.department;
        this.classes = response.classes || [];
        this.absences = response.absences || [];
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('API Error:', err);
        this.isLoading = false;
        this.cdr.detectChanges();
      },
    });
  }
}

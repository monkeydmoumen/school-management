import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../services/auth';
import { SubmitHomeworkModalComponent } from '../student-dashboard/components/submit-homework-modal/submit-homework-modal';

@Component({
  selector: 'app-student-subject-view',
  standalone: true,
  imports: [CommonModule, SubmitHomeworkModalComponent],
  templateUrl: './student-subject-view.html',
  styleUrls: ['./student-subject-view.css']
})
export class StudentSubjectViewComponent implements OnInit {
  assignmentId = '';
  posts: any[] = [];
  isLoading = true;
  selectedPostToSubmit: any = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.assignmentId = this.route.snapshot.paramMap.get('assignmentId') || '';
    this.fetchFeed();
  }

  fetchFeed() {
    const token = this.authService.getToken();
    const headers = new HttpHeaders().set('Authorization', `Bearer ${token}`);
    
    this.http.get(`http://localhost:3000/api/student/subject/${this.assignmentId}`, { headers }).subscribe({
      next: (res: any) => {
        this.posts = res;
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error(err);
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  goBack() { this.router.navigate(['/student']); }

  openSubmitModal(post: any) { this.selectedPostToSubmit = post; }
  closeSubmitModal() { this.selectedPostToSubmit = null; }

  handleSubmit(data: any) {
    const token = this.authService.getToken();
    const headers = new HttpHeaders().set('Authorization', `Bearer ${token}`);
    const payload = { ...data, activityId: this.selectedPostToSubmit.id };

    this.http.post('http://localhost:3000/api/student/submit', payload, { headers }).subscribe({
      next: () => {
        this.selectedPostToSubmit = null;
        this.fetchFeed(); // Reload to show submitted status
      },
      error: (err) => console.error(err)
    });
  }
}
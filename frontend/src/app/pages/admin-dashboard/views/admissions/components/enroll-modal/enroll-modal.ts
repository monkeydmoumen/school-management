import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../../../../../services/auth';

@Component({
  selector: 'app-enroll-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './enroll-modal.html',
  styleUrls: ['./enroll-modal.css']
})
export class EnrollModalComponent implements OnInit {
  @Input() application: any;
  @Output() close = new EventEmitter<void>();
  @Output() enrolled = new EventEmitter<void>();

  classrooms: any[] = [];
  academicYears: any[] = [];
  
  selectedClassroomId = '';
  selectedYearId = '';
  isSubmitting = false;

  generatedCredentials: any = null;

  constructor(private http: HttpClient, private authService: AuthService) {}

  ngOnInit() {
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.authService.getToken()}`);
    
    this.http.get('http://localhost:3000/api/admin/classrooms', { headers }).subscribe({
      next: (res: any) => this.classrooms = res
    });

    this.http.get('http://localhost:3000/api/admin/academic-years', { headers }).subscribe({
      next: (res: any) => this.academicYears = res
    });
  }

  closeModal() { this.close.emit(); }

  enroll() {
    if (!this.selectedClassroomId || !this.selectedYearId) return;
    
    this.isSubmitting = true;
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.authService.getToken()}`);
    
    // Flow 1: From Unassigned List (Already Approved)
    if (this.application.isAlreadyApproved) {
      this.performEnrollment(this.application.studentId);
      return;
    }

    // Flow 2: From Admissions (Approve then Enroll)
    this.http.post(`http://localhost:3000/api/admin/admissions/applications/${this.application.id}/approve`, {}, { headers }).subscribe({
      next: (approveRes: any) => {
        this.generatedCredentials = { 
          email: approveRes.studentEmail, 
          password: approveRes.studentPassword, 
          studentNumber: approveRes.studentNumber 
        };
        this.performEnrollment(approveRes.studentId);
      },
      error: (err) => { 
        console.error('Approval Error:', err); 
        this.isSubmitting = false; 
      }
    });
  }

  // Single function to handle the actual enrollment
  performEnrollment(studentId: string) {
    const headers = new HttpHeaders().set('Authorization', `Bearer ${this.authService.getToken()}`);
    const payload = { 
      studentId, 
      classroomId: this.selectedClassroomId, 
      academicYearId: this.selectedYearId 
    };

    this.http.post('http://localhost:3000/api/admin/enroll-student', payload, { headers }).subscribe({
      next: () => {
        this.isSubmitting = false;
        this.enrolled.emit(); // Tell parent to refresh
        
        // If it was from the Unassigned list, close immediately
        if (this.application.isAlreadyApproved) {
          this.close.emit(); 
        }
      },
      error: (err) => { 
        console.error('Enrollment Error:', err); 
        this.isSubmitting = false; 
      }
    });
  }
}
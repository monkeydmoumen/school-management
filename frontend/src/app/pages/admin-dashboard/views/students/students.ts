import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../../../services/auth';

@Component({
  selector: 'app-students',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './students.html',
  styleUrls: ['./students.css'],
})
export class StudentsComponent implements OnInit {
  students: any[] = [];
  filteredStudents: any[] = [];
  levels: any[] = [];
  classrooms: any[] = [];
  academicYears: any[] = [];

  searchQuery = '';
  filterLevelId = 'all';
  filterClassroomId = 'all';

  selectedStudent: any = null;
  resetResult: { email: string; newPassword: string } | null = null;
  successMessage = '';
  errorMessage = '';
  isLoading = true;

  // Quick enroll modal
  enrollTargetStudent: any = null;
  enrollClassroomId = '';
  enrollYearId = '';
  isSaving = false;

  // Bulk import modal
  showBulkImport = false;
  bulkYearId = '';
  bulkJsonText =
    '[\n  { "firstName": "Amina", "lastName": "Trabelsi", "dateOfBirth": "2016-05-12", "gender": "FEMALE", "levelName": "3rd Year", "classroomName": "3A", "parentPhone": "22123456" }\n]';

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.fetchAll();
  }

  private getHeaders() {
    return new HttpHeaders().set('Authorization', `Bearer ${this.authService.getToken()}`);
  }

  fetchAll() {
    this.isLoading = true;
    const headers = this.getHeaders();

    this.http.get('http://localhost:3000/api/admin/levels', { headers }).subscribe({
      next: (res: any) => (this.levels = res || []),
    });
    this.http.get('http://localhost:3000/api/admin/classrooms', { headers }).subscribe({
      next: (res: any) => {
        this.classrooms = res || [];
        if (this.classrooms.length > 0 && !this.enrollClassroomId) {
          this.enrollClassroomId = this.classrooms[0].id;
        }
      },
    });
    this.http.get('http://localhost:3000/api/admin/academic-years', { headers }).subscribe({
      next: (res: any) => {
        this.academicYears = res || [];
        if (this.academicYears.length > 0) {
          const active = this.academicYears.find((y) => y.status === 'ACTIVE') || this.academicYears[0];
          if (!this.enrollYearId) this.enrollYearId = active.id;
          if (!this.bulkYearId) this.bulkYearId = active.id;
        }
      },
    });

    this.http.get('http://localhost:3000/api/admin/students', { headers }).subscribe({
      next: (res: any) => {
        this.students = res || [];
        this.applyFilters();
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      },
    });
  }

  applyFilters() {
    const q = this.searchQuery.trim().toLowerCase();
    this.filteredStudents = this.students.filter((s) => {
      const fullName = `${s.membership?.user?.profile?.firstName || ''} ${s.membership?.user?.profile?.lastName || ''}`.toLowerCase();
      const email = (s.membership?.user?.email || '').toLowerCase();
      const num = (s.studentNumber || '').toLowerCase();

      if (q && !fullName.includes(q) && !email.includes(q) && !num.includes(q)) return false;

      if (this.filterLevelId !== 'all') {
        const stuLvl = s.levelId || s.enrollments?.[0]?.classroom?.levelId;
        if (stuLvl !== this.filterLevelId) return false;
      }

      if (this.filterClassroomId === 'unassigned') {
        if (s.enrollments && s.enrollments.length > 0) return false;
      } else if (this.filterClassroomId !== 'all') {
        if (!s.enrollments?.some((e: any) => e.classroomId === this.filterClassroomId)) return false;
      }

      return true;
    });
  }

  getAttendanceCounts(student: any) {
    const counts = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 };
    for (const a of student.attendance || []) {
      if (a.status in counts) counts[a.status as keyof typeof counts]++;
    }
    return counts;
  }

  viewStudent(student: any) {
    this.selectedStudent = student;
  }

  resetPassword(student: any, event?: Event) {
    if (event) event.stopPropagation();
    const email = student.membership?.user?.email;
    if (!email) return;
    const name = `${student.membership?.user?.profile?.firstName || ''} ${student.membership?.user?.profile?.lastName || ''}`.trim();
    if (!confirm(`Generate a new temporary password for ${name} (${email})?`)) return;

    this.errorMessage = '';
    this.successMessage = '';
    this.http
      .post('http://localhost:3000/api/admin/reset-password', { email }, { headers: this.getHeaders() })
      .subscribe({
        next: (res: any) => {
          this.resetResult = { email: res.email, newPassword: res.newPassword };
          this.successMessage = `Password reset for ${res.email}`;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Failed to reset password';
          this.cdr.detectChanges();
        },
      });
  }

  openEnroll(student: any, event?: Event) {
    if (event) event.stopPropagation();
    this.enrollTargetStudent = student;
    if (student.enrollments?.[0]?.classroomId) {
      this.enrollClassroomId = student.enrollments[0].classroomId;
    } else if (student.levelId) {
      const match = this.classrooms.find((c) => c.levelId === student.levelId);
      if (match) this.enrollClassroomId = match.id;
    }
  }

  saveEnrollment() {
    if (!this.enrollTargetStudent || !this.enrollClassroomId || !this.enrollYearId || this.isSaving) return;
    this.isSaving = true;
    this.errorMessage = '';

    this.http
      .post(
        'http://localhost:3000/api/admin/enroll-student',
        {
          studentId: this.enrollTargetStudent.id,
          classroomId: this.enrollClassroomId,
          academicYearId: this.enrollYearId,
        },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.enrollTargetStudent = null;
          this.successMessage = 'Student classroom enrollment updated!';
          this.fetchAll();
        },
        error: (err) => {
          this.isSaving = false;
          this.errorMessage = err.error?.message || 'Failed to enroll student';
          this.cdr.detectChanges();
        },
      });
  }

  submitBulkImport() {
    if (!this.bulkYearId || this.isSaving) return;
    let parsed: any[];
    try {
      parsed = JSON.parse(this.bulkJsonText);
      if (!Array.isArray(parsed)) throw new Error('Must be a JSON array');
    } catch (e: any) {
      this.errorMessage = `Invalid JSON: ${e.message}`;
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';
    this.http
      .post(
        'http://localhost:3000/api/admin/students/bulk-import',
        { academicYearId: this.bulkYearId, students: parsed },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          this.showBulkImport = false;
          this.successMessage = `Imported ${res.success} student(s) (${res.failed} failed).`;
          if (res.errors?.length) {
            this.errorMessage = res.errors.join(' | ');
          }
          this.fetchAll();
        },
        error: (err) => {
          this.isSaving = false;
          this.errorMessage = err.error?.message || 'Bulk import failed';
          this.cdr.detectChanges();
        },
      });
  }
}

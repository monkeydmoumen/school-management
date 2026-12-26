import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../../../services/auth';

@Component({
  selector: 'app-teachers',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './teachers.html',
  styleUrls: ['./teachers.css'],
})
export class TeachersComponent implements OnInit {
  teachers: any[] = [];
  departments: any[] = [];
  classrooms: any[] = [];
  absences: any[] = [];
  isLoading = true;

  successMessage = '';
  errorMessage = '';
  resetResult: { email: string; newPassword: string } | null = null;

  // Create Teacher form
  showCreateModal = false;
  newTeacher = {
    firstName: '',
    lastName: '',
    email: '',
    password: 'Teacher123!',
    departmentId: '',
    employeeNumber: '',
    title: '',
    phone: '',
    officeLocation: '',
  };

  // Assign Classroom modal
  assignTargetTeacher: any = null;
  assignClassroomId = '';
  selectedSubjectIds = new Set<string>();

  // Post Teacher Absence modal
  showAbsenceModal = false;
  absenceForm = {
    teacherId: '',
    date: new Date().toISOString().split('T')[0],
    endDate: '',
    status: 'ABSENT' as 'ABSENT' | 'LATE' | 'EXCUSED',
    reason: '',
    notifyStudents: true,
  };

  isSaving = false;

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

    this.http.get('http://localhost:3000/api/admin/departments', { headers }).subscribe({
      next: (res: any) => {
        this.departments = res || [];
        if (this.departments.length > 0 && !this.newTeacher.departmentId) {
          this.newTeacher.departmentId = this.departments[0].id;
        }
      },
    });

    this.http.get('http://localhost:3000/api/admin/classrooms', { headers }).subscribe({
      next: (res: any) => {
        this.classrooms = res || [];
        if (this.classrooms.length > 0 && !this.assignClassroomId) {
          this.assignClassroomId = this.classrooms[0].id;
        }
      },
    });

    this.http.get('http://localhost:3000/api/admin/teacher-absences', { headers }).subscribe({
      next: (res: any) => {
        this.absences = res || [];
        this.cdr.detectChanges();
      },
    });

    this.http.get('http://localhost:3000/api/admin/teachers', { headers }).subscribe({
      next: (res: any) => {
        this.teachers = res || [];
        if (this.teachers.length > 0 && !this.absenceForm.teacherId) {
          this.absenceForm.teacherId = this.teachers[0].id;
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      },
    });
  }

  getUniqueClasses(teacher: any): Array<{ classroomId: string; classroomName: string; assignments: any[] }> {
    const map = new Map<string, { classroomId: string; classroomName: string; assignments: any[] }>();
    for (const a of teacher.teachingAssignments || []) {
      const cid = a.classroomId;
      if (!map.has(cid)) {
        map.set(cid, {
          classroomId: cid,
          classroomName: a.classroom?.name || 'Class',
          assignments: [],
        });
      }
      map.get(cid)!.assignments.push(a);
    }
    return Array.from(map.values());
  }

  createTeacher() {
    if (!this.newTeacher.firstName.trim() || !this.newTeacher.lastName.trim() || !this.newTeacher.email.trim() || this.isSaving) {
      return;
    }
    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.http
      .post('http://localhost:3000/api/admin/teachers', this.newTeacher, { headers: this.getHeaders() })
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.showCreateModal = false;
          this.successMessage = `Teacher ${this.newTeacher.firstName} ${this.newTeacher.lastName} created!`;
          this.newTeacher = {
            firstName: '',
            lastName: '',
            email: '',
            password: 'Teacher123!',
            departmentId: this.departments[0]?.id || '',
            employeeNumber: '',
            title: '',
            phone: '',
            officeLocation: '',
          };
          this.fetchAll();
        },
        error: (err) => {
          this.isSaving = false;
          this.errorMessage = err.error?.message || 'Failed to create teacher';
          this.cdr.detectChanges();
        },
      });
  }

  openAssignModal(teacher: any) {
    this.assignTargetTeacher = teacher;
    this.selectedSubjectIds.clear();
  }

  assignTeacherToClass() {
    if (!this.assignTargetTeacher || !this.assignClassroomId || this.isSaving) return;
    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';

    const payload: any = {
      teacherId: this.assignTargetTeacher.id,
      classroomId: this.assignClassroomId,
    };
    if (this.selectedSubjectIds.size > 0) {
      payload.subjectIds = Array.from(this.selectedSubjectIds);
    }

    this.http
      .post('http://localhost:3000/api/admin/assign-teacher', payload, { headers: this.getHeaders() })
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.assignTargetTeacher = null;
          this.successMessage = 'Teacher assigned to classroom!';
          this.fetchAll();
        },
        error: (err) => {
          this.isSaving = false;
          this.errorMessage = err.error?.message || 'Failed to assign teacher';
          this.cdr.detectChanges();
        },
      });
  }

  removeAssignment(assignment: any) {
    if (!confirm(`Remove ${assignment.subject?.name} in ${assignment.classroom?.name}?`)) return;
    this.http
      .delete(`http://localhost:3000/api/admin/teaching-assignments/${assignment.id}`, {
        headers: this.getHeaders(),
      })
      .subscribe({
        next: () => {
          this.successMessage = 'Teaching assignment removed.';
          this.fetchAll();
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Failed to remove assignment';
          this.cdr.detectChanges();
        },
      });
  }

  openAbsenceModal(teacher?: any) {
    if (teacher) this.absenceForm.teacherId = teacher.id;
    this.showAbsenceModal = true;
  }

  submitAbsence() {
    if (!this.absenceForm.teacherId || !this.absenceForm.date || this.isSaving) return;
    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';

    const payload: any = {
      teacherId: this.absenceForm.teacherId,
      date: this.absenceForm.date,
      status: this.absenceForm.status,
      reason: this.absenceForm.reason.trim() || undefined,
      notifyStudents: this.absenceForm.notifyStudents,
    };
    if (this.absenceForm.endDate) payload.endDate = this.absenceForm.endDate;

    this.http
      .post('http://localhost:3000/api/admin/teacher-absences', payload, { headers: this.getHeaders() })
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.showAbsenceModal = false;
          this.absenceForm.reason = '';
          this.absenceForm.endDate = '';
          this.successMessage = 'Teacher absence recorded & students notified!';
          this.fetchAll();
        },
        error: (err) => {
          this.isSaving = false;
          this.errorMessage = err.error?.message || 'Failed to record teacher absence';
          this.cdr.detectChanges();
        },
      });
  }

  deleteAbsence(absence: any) {
    if (!confirm('Remove this teacher absence notice?')) return;
    this.http
      .delete(`http://localhost:3000/api/admin/teacher-absences/${absence.id}`, {
        headers: this.getHeaders(),
      })
      .subscribe({
        next: () => {
          this.successMessage = 'Absence notice removed.';
          this.fetchAll();
        },
      });
  }

  resetTeacherPassword(teacher: any) {
    const email = teacher.membership?.user?.email;
    if (!email) return;
    if (!confirm(`Reset password for ${email}?`)) return;

    this.http
      .post('http://localhost:3000/api/admin/reset-password', { email }, { headers: this.getHeaders() })
      .subscribe({
        next: (res: any) => {
          this.resetResult = { email: res.email, newPassword: res.newPassword };
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Failed to reset password';
          this.cdr.detectChanges();
        },
      });
  }
}

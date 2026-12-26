import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../../../services/auth';

@Component({
  selector: 'app-classrooms',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './classrooms.html',
  styleUrls: ['./classrooms.css'],
})
export class ClassroomsComponent implements OnInit {
  classrooms: any[] = [];
  filteredClassrooms: any[] = [];
  levels: any[] = [];
  academicYears: any[] = [];

  selectedLevelId = 'all';
  isLoading = true;
  expandedClassId: string | null = null;

  showCreateForm = false;
  newClassName = '';
  newClassLevelId = '';
  newClassYearId = '';
  isSaving = false;

  successMessage = '';
  errorMessage = '';

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.fetchAll();
  }

  getHeaders() {
    const token = this.authService.getToken();
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  fetchAll() {
    this.isLoading = true;
    const headers = this.getHeaders();

    this.http.get('http://localhost:3000/api/admin/levels', { headers }).subscribe({
      next: (lvls: any) => {
        this.levels = lvls;
        if (lvls.length > 0 && !this.newClassLevelId) {
          this.newClassLevelId = lvls[0].id;
        }
      },
    });

    this.http.get('http://localhost:3000/api/admin/academic-years', { headers }).subscribe({
      next: (yrs: any) => {
        this.academicYears = yrs;
        if (yrs.length > 0 && !this.newClassYearId) {
          this.newClassYearId = yrs[0].id;
        }
      },
    });

    this.fetchClassrooms();
  }

  fetchClassrooms() {
    this.http.get('http://localhost:3000/api/admin/classrooms', { headers: this.getHeaders() }).subscribe({
      next: (res: any) => {
        this.classrooms = res;
        this.applyFilter();
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error(err);
        this.isLoading = false;
        this.cdr.detectChanges();
      },
    });
  }

  applyFilter() {
    if (this.selectedLevelId === 'all') {
      this.filteredClassrooms = this.classrooms;
    } else {
      this.filteredClassrooms = this.classrooms.filter((c) => c.levelId === this.selectedLevelId);
    }
  }

  toggleClass(classId: string) {
    this.expandedClassId = this.expandedClassId === classId ? null : classId;
  }

  getClassAverage(cls: any): string {
    const enrollments = cls.enrollments || [];
    if (enrollments.length === 0) return '0.00';
    const sum = enrollments.reduce(
      (acc: number, enr: any) => acc + (Number(enr.student?.application?.previousYearAverage) || 0),
      0,
    );
    return (sum / enrollments.length).toFixed(2);
  }

  getTotalEnrolled(): number {
    return this.filteredClassrooms.reduce((sum, c) => sum + (c.enrollments?.length || 0), 0);
  }

  createClassroom() {
    if (!this.newClassName.trim() || !this.newClassLevelId || !this.newClassYearId || this.isSaving) return;

    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.http
      .post(
        'http://localhost:3000/api/admin/classrooms',
        {
          name: this.newClassName.trim(),
          levelId: this.newClassLevelId,
          academicYearId: this.newClassYearId,
        },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.newClassName = '';
          this.showCreateForm = false;
          this.successMessage = 'Classroom created!';
          this.fetchClassrooms();
        },
        error: (err) => {
          this.isSaving = false;
          this.errorMessage = err.error?.message || 'Could not create classroom';
          this.cdr.detectChanges();
        },
      });
  }

  unassignStudent(enrollment: any, cls: any, event: Event) {
    event.stopPropagation();
    const name = `${enrollment.student?.membership?.user?.profile?.firstName || ''} ${enrollment.student?.membership?.user?.profile?.lastName || ''}`.trim();
    if (!confirm(`Remove ${name} from ${cls.name} and send back to Unassigned Students?`)) return;

    this.errorMessage = '';
    this.successMessage = '';

    this.http
      .delete(`http://localhost:3000/api/admin/enrollments/${enrollment.id}`, { headers: this.getHeaders() })
      .subscribe({
        next: (res: any) => {
          this.successMessage = res.message || `${name} sent back to unassigned.`;
          this.fetchClassrooms();
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Failed to unassign student';
          this.cdr.detectChanges();
        },
      });
  }

  emptyClassroom(cls: any, event: Event) {
    event.stopPropagation();
    const count = cls.enrollments?.length || 0;
    if (count === 0) return;
    if (!confirm(`Send all ${count} student(s) in ${cls.name} back to Unassigned Students? (Classroom ${cls.name} will be kept.)`)) {
      return;
    }

    this.errorMessage = '';
    this.successMessage = '';

    this.http
      .delete(`http://localhost:3000/api/admin/classrooms/${cls.id}/enrollments`, { headers: this.getHeaders() })
      .subscribe({
        next: (res: any) => {
          this.successMessage = res.message;
          this.fetchClassrooms();
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Failed to clear classroom';
          this.cdr.detectChanges();
        },
      });
  }

  clearAllDisplayedClasses() {
    const total = this.getTotalEnrolled();
    if (total === 0) return;
    const scopeText =
      this.selectedLevelId === 'all'
        ? 'all classrooms'
        : `all classrooms in ${this.levels.find((l) => l.id === this.selectedLevelId)?.name || 'this level'}`;

    if (!confirm(`Send all ${total} student(s) from ${scopeText} back to Unassigned Students so you can re-divide them?`)) {
      return;
    }

    this.errorMessage = '';
    this.successMessage = '';

    this.http
      .post(
        'http://localhost:3000/api/admin/classrooms/clear-all',
        { levelId: this.selectedLevelId },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: (res: any) => {
          this.successMessage = res.message;
          this.fetchClassrooms();
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Failed to unassign students';
          this.cdr.detectChanges();
        },
      });
  }

  deleteClassroom(cls: any, event: Event) {
    event.stopPropagation();
    const count = cls.enrollments?.length || 0;
    const msg =
      count > 0
        ? `Delete classroom "${cls.name}" and send its ${count} student(s) back to Unassigned Students?`
        : `Delete empty classroom "${cls.name}"?`;

    if (!confirm(msg)) return;

    this.errorMessage = '';
    this.successMessage = '';

    this.http
      .delete(`http://localhost:3000/api/admin/classrooms/${cls.id}`, { headers: this.getHeaders() })
      .subscribe({
        next: (res: any) => {
          if (this.expandedClassId === cls.id) this.expandedClassId = null;
          this.successMessage = res.message;
          this.fetchClassrooms();
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Failed to delete classroom';
          this.cdr.detectChanges();
        },
      });
  }
}

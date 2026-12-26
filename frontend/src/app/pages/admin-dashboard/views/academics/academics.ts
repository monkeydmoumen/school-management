import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../../../services/auth';

@Component({
  selector: 'app-academics',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './academics.html',
  styleUrls: ['./academics.css'],
})
export class AcademicsComponent implements OnInit {
  levels: any[] = [];
  departments: any[] = [];
  academicYears: any[] = [];
  selectedLevel: any = null;

  isLoading = true;
  successMessage = '';
  errorMessage = '';

  // Forms visibility
  showLevelForm = false;
  showDepartmentForm = false;
  showSubjectForm = false;
  showYearForm = false;
  showAssignPanel = false;

  // New Academic Year
  newYearName = '';
  newYearStart = '';
  newYearEnd = '';
  newYearStatus: 'ACTIVE' | 'UPCOMING' = 'ACTIVE';

  // New Level
  newLevelName = '';
  newLevelOrder: number | null = null;

  // New Department
  newDepartmentName = '';
  newDepartmentDescription = '';

  // New Subject
  newSubjectDeptId = '';
  newSubjectCode = '';
  newSubjectName = '';
  newSubjectCoeff = 1;

  // Subject Assignment Checkboxes
  selectedSubjectIds = new Set<string>();
  isSubmitting = false;

  // Department badge colors
  deptColors = ['#0f766e', '#2563eb', '#d97706', '#7c3aed', '#e11d48', '#0891b2'];

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.fetchAll();
  }

  getHeaders() {
    return new HttpHeaders().set('Authorization', `Bearer ${this.authService.getToken()}`);
  }

  fetchAll() {
    this.isLoading = true;
    const headers = this.getHeaders();

    this.http.get('http://localhost:3000/api/admin/levels', { headers }).subscribe({
      next: (lvls: any) => {
        this.levels = lvls;
        if (this.levels.length > 0) {
          const prevId = this.selectedLevel?.id;
          this.selectedLevel =
            this.levels.find((l) => l.id === prevId) ||
            this.levels.find((l) => l.order === 3) ||
            this.levels[0];
        }
        this.http.get('http://localhost:3000/api/admin/departments', { headers }).subscribe({
          next: (depts: any) => {
            this.departments = depts;
            if (this.departments.length > 0 && !this.newSubjectDeptId) {
              this.newSubjectDeptId = this.departments[0].id;
            }
            this.isLoading = false;
            this.cdr.detectChanges();
          },
          error: () => {
            this.isLoading = false;
            this.cdr.detectChanges();
          },
        });

        this.http.get('http://localhost:3000/api/admin/academic-years', { headers }).subscribe({
          next: (yrs: any) => {
            this.academicYears = yrs || [];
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

  selectLevel(level: any) {
    this.selectedLevel = level;
    this.selectedSubjectIds.clear();
  }

  getTotalSubjectsCount(): number {
    return this.departments.reduce((sum, d) => sum + (d.subjects?.length || 0), 0);
  }

  getTotalTeachersCount(): number {
    return this.departments.reduce((sum, d) => sum + (d._count?.teachers || 0), 0);
  }

  getDeptColor(deptId: string): string {
    const idx = this.departments.findIndex((d) => d.id === deptId);
    return this.deptColors[(idx >= 0 ? idx : 0) % this.deptColors.length];
  }

  // Group subjects assigned to the selected level by department
  getGroupedLevelSubjects(): Array<{ department: any; items: Array<{ levelSubjectId: string; coefficient: number; subject: any }>; color: string }> {
    if (!this.selectedLevel?.levelSubjects) return [];

    const map = new Map<string, { department: any; items: Array<{ levelSubjectId: string; coefficient: number; subject: any }>; color: string }>();
    for (const ls of this.selectedLevel.levelSubjects) {
      const dept = ls.subject?.department;
      const deptId = dept?.id || 'unknown';
      if (!map.has(deptId)) {
        map.set(deptId, {
          department: dept || { id: 'unknown', name: 'Other' },
          items: [],
          color: this.getDeptColor(deptId),
        });
      }
      map.get(deptId)!.items.push({
        levelSubjectId: ls.id,
        coefficient: ls.coefficient ?? ls.subject?.coefficient ?? 1,
        subject: ls.subject,
      });
    }

    return Array.from(map.values()).sort((a, b) =>
      a.department.name.localeCompare(b.department.name),
    );
  }

  isSubjectAssignedToSelectedLevel(subjectId: string): boolean {
    return !!this.selectedLevel?.levelSubjects?.some((ls: any) => ls.subjectId === subjectId);
  }

  toggleSubjectSelection(subjectId: string) {
    if (this.selectedSubjectIds.has(subjectId)) {
      this.selectedSubjectIds.delete(subjectId);
    } else {
      this.selectedSubjectIds.add(subjectId);
    }
  }

  selectAllInDepartment(dept: any) {
    const unassigned = (dept.subjects || []).filter(
      (s: any) => !this.isSubjectAssignedToSelectedLevel(s.id),
    );
    const allSelected = unassigned.every((s: any) => this.selectedSubjectIds.has(s.id));

    for (const s of unassigned) {
      if (allSelected) {
        this.selectedSubjectIds.delete(s.id);
      } else {
        this.selectedSubjectIds.add(s.id);
      }
    }
  }

  assignSelectedSubjects() {
    if (!this.selectedLevel || this.selectedSubjectIds.size === 0 || this.isSubmitting) return;

    this.isSubmitting = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.http
      .post(
        'http://localhost:3000/api/admin/levels/assign-subjects',
        {
          levelId: this.selectedLevel.id,
          subjectIds: Array.from(this.selectedSubjectIds),
        },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: () => {
          this.isSubmitting = false;
          this.successMessage = `Assigned ${this.selectedSubjectIds.size} subject(s) to ${this.selectedLevel.name}!`;
          this.selectedSubjectIds.clear();
          this.showAssignPanel = false;
          this.fetchAll();
        },
        error: (err) => {
          this.isSubmitting = false;
          this.errorMessage = err.error?.message || 'Failed to assign subjects';
          this.cdr.detectChanges();
        },
      });
  }

  unassignSubject(subject: any) {
    if (!this.selectedLevel) return;
    if (!confirm(`Remove "${subject.name}" from ${this.selectedLevel.name}?`)) return;

    this.errorMessage = '';
    this.successMessage = '';

    this.http
      .delete(
        `http://localhost:3000/api/admin/levels/${this.selectedLevel.id}/subjects/${subject.id}`,
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: () => {
          this.successMessage = `Removed "${subject.name}" from ${this.selectedLevel.name}.`;
          this.fetchAll();
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Failed to remove subject';
          this.cdr.detectChanges();
        },
      });
  }

  createLevel() {
    if (!this.newLevelName.trim() || this.newLevelOrder === null || this.isSubmitting) return;

    this.isSubmitting = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.http
      .post(
        'http://localhost:3000/api/admin/levels',
        { name: this.newLevelName.trim(), order: Number(this.newLevelOrder) },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: () => {
          this.isSubmitting = false;
          this.successMessage = `Level "${this.newLevelName.trim()}" created!`;
          this.newLevelName = '';
          this.newLevelOrder = null;
          this.showLevelForm = false;
          this.fetchAll();
        },
        error: (err) => {
          this.isSubmitting = false;
          this.errorMessage = err.error?.message || 'Could not create level';
          this.cdr.detectChanges();
        },
      });
  }

  createDepartment() {
    if (!this.newDepartmentName.trim() || this.isSubmitting) return;

    this.isSubmitting = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.http
      .post(
        'http://localhost:3000/api/admin/departments',
        {
          name: this.newDepartmentName.trim(),
          description: this.newDepartmentDescription.trim() || undefined,
        },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: () => {
          this.isSubmitting = false;
          this.successMessage = `Department "${this.newDepartmentName.trim()}" created!`;
          this.newDepartmentName = '';
          this.newDepartmentDescription = '';
          this.showDepartmentForm = false;
          this.fetchAll();
        },
        error: (err) => {
          this.isSubmitting = false;
          this.errorMessage = err.error?.message || 'Could not create department';
          this.cdr.detectChanges();
        },
      });
  }

  createSubject() {
    if (!this.newSubjectDeptId || !this.newSubjectCode.trim() || !this.newSubjectName.trim() || this.isSubmitting) {
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.http
      .post(
        'http://localhost:3000/api/admin/subjects',
        {
          departmentId: this.newSubjectDeptId,
          code: this.newSubjectCode.trim().toUpperCase(),
          name: this.newSubjectName.trim(),
          coefficient: Number(this.newSubjectCoeff) || 1,
        },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: () => {
          this.isSubmitting = false;
          this.successMessage = `Subject "${this.newSubjectName.trim()}" created!`;
          this.newSubjectCode = '';
          this.newSubjectName = '';
          this.newSubjectCoeff = 1;
          this.showSubjectForm = false;
          this.fetchAll();
        },
        error: (err) => {
          this.isSubmitting = false;
          this.errorMessage = err.error?.message || 'Could not create subject';
          this.cdr.detectChanges();
        },
      });
  }

  updateLevelSubjectCoefficient(item: { coefficient: number; subject: any }, newCoeff: any) {
    if (!this.selectedLevel) return;
    const val = parseFloat(newCoeff);
    if (isNaN(val) || val <= 0 || val === item.coefficient) return;

    this.errorMessage = '';
    this.successMessage = '';
    this.http
      .post(
        `http://localhost:3000/api/admin/levels/${this.selectedLevel.id}/subjects/${item.subject.id}/coefficient`,
        { coefficient: val },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: () => {
          item.coefficient = val;
          this.successMessage = `Updated ${item.subject.name} coefficient in ${this.selectedLevel.name} to ${val}.`;
          this.fetchAll();
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Failed to update level coefficient';
          this.cdr.detectChanges();
        },
      });
  }

  createAcademicYear() {
    if (!this.newYearName.trim() || !this.newYearStart || !this.newYearEnd || this.isSubmitting) return;
    this.isSubmitting = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.http
      .post(
        'http://localhost:3000/api/admin/academic-years',
        {
          name: this.newYearName.trim(),
          startDate: this.newYearStart,
          endDate: this.newYearEnd,
          status: this.newYearStatus,
        },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: () => {
          this.isSubmitting = false;
          this.successMessage = `Academic year "${this.newYearName.trim()}" created!`;
          this.newYearName = '';
          this.newYearStart = '';
          this.newYearEnd = '';
          this.showYearForm = false;
          this.fetchAll();
        },
        error: (err) => {
          this.isSubmitting = false;
          this.errorMessage = err.error?.message || 'Could not create academic year';
          this.cdr.detectChanges();
        },
      });
  }

  activateAcademicYear(year: any) {
    this.http
      .patch(
        `http://localhost:3000/api/admin/academic-years/${year.id}/status`,
        { status: 'ACTIVE' },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: () => {
          this.successMessage = `${year.name} is now the active academic year.`;
          this.fetchAll();
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Failed to update academic year';
          this.cdr.detectChanges();
        },
      });
  }

  updateCoefficient(subject: any, newCoeff: any) {
    const val = parseFloat(newCoeff);
    if (isNaN(val) || val <= 0 || val === subject.coefficient) return;

    this.http
      .post(
        `http://localhost:3000/api/admin/subjects/${subject.id}`,
        { coefficient: val },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: () => {
          subject.coefficient = val;
          this.successMessage = `Updated coefficient for ${subject.name} to ${val}.`;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Failed to update coefficient';
          this.cdr.detectChanges();
        },
      });
  }
}

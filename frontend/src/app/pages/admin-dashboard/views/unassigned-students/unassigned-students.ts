import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import * as L from 'leaflet';
import { AuthService } from '../../../../services/auth';
import { EnrollModalComponent } from '../admissions/components/enroll-modal/enroll-modal';

@Component({
  selector: 'app-unassigned-students',
  standalone: true,
  imports: [CommonModule, FormsModule, EnrollModalComponent],
  templateUrl: './unassigned-students.html',
  styleUrls: ['./unassigned-students.css'],
})
export class UnassignedStudentsComponent implements OnInit, OnDestroy {
  allStudents: any[] = [];
  filteredStudents: any[] = [];
  levels: any[] = [];
  academicYears: any[] = [];

  selectedLevelId = 'all';
  selectedYearId = '';
  selectedStrategy = 'balanced_avg';
  clusterCount = 4;
  showMap = false;

  strategies = [
    { value: 'balanced_avg', label: 'Balanced by Average (Snake Draft)' },
    { value: 'tiered_avg', label: 'Ranked Tiers (Good → Weak Classes)' },
    { value: 'balanced_gender', label: 'Balanced by Gender & Average' },
    { value: 'kmeans_geo', label: 'Map Proximity (K-Means Clustering)' },
    { value: 'alphabetical', label: 'Alphabetical (A–Z)' },
  ];

  clusterColors = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

  isLoading = true;
  studentToEnroll: any = null;

  // Smart Preview & Assignment State
  isDistributing = false;
  isAssigning = false;
  distributionResult: any[] = [];
  hasPreviewed = false;
  successMessage = '';
  errorMessage = '';

  private map: L.Map | null = null;
  private mapLayerGroup: L.LayerGroup | null = null;

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.fetchData();
  }

  ngOnDestroy() {
    this.destroyMap();
  }

  getHeaders() {
    return new HttpHeaders().set('Authorization', `Bearer ${this.authService.getToken()}`);
  }

  fetchData() {
    this.isLoading = true;
    this.http.get('http://localhost:3000/api/admin/academic-years', { headers: this.getHeaders() }).subscribe({
      next: (yearsRes: any) => {
        this.academicYears = yearsRes;
        if (this.academicYears.length > 0 && !this.selectedYearId) {
          this.selectedYearId = this.academicYears[0].id;
        }

        this.http.get('http://localhost:3000/api/admin/levels', { headers: this.getHeaders() }).subscribe({
          next: (levelsRes: any) => {
            this.levels = levelsRes;

            this.http.get('http://localhost:3000/api/admin/students', { headers: this.getHeaders() }).subscribe({
              next: (studentsRes: any) => {
                this.allStudents = studentsRes.filter((s: any) => s.enrollments.length === 0);
                this.applyFilter();
                this.isLoading = false;
                this.cdr.detectChanges();
              },
              error: () => {
                this.isLoading = false;
              },
            });
          },
          error: () => {
            this.isLoading = false;
          },
        });
      },
      error: () => {
        this.isLoading = false;
      },
    });
  }

  applyFilter() {
    if (this.selectedLevelId === 'all') {
      this.filteredStudents = this.allStudents;
    } else {
      this.filteredStudents = this.allStudents.filter(
        (student: any) => student.levelId === this.selectedLevelId,
      );
    }
    this.hasPreviewed = false;
    this.distributionResult = [];
    this.destroyMap();
  }

  onStrategyChange() {
    if (this.selectedStrategy === 'kmeans_geo') {
      this.showMap = true;
    }
    if (this.hasPreviewed) {
      this.autoDistribute();
    }
  }

  getStudentAverage(student: any): string {
    const avg = student.application?.previousYearAverage;
    return avg !== null && avg !== undefined ? Number(avg).toFixed(2) : 'N/A';
  }

  hasGps(student: any): boolean {
    const lat = student.latitude ?? student.application?.latitude;
    const lng = student.longitude ?? student.application?.longitude;
    return lat !== null && lat !== undefined && lng !== null && lng !== undefined;
  }

  openEnrollModal(student: any) {
    this.studentToEnroll = {
      studentFirstName: student.membership.user.profile.firstName,
      studentLastName: student.membership.user.profile.lastName,
      studentId: student.id,
      isAlreadyApproved: true,
    };
  }

  onEnrollmentSuccess() {
    this.fetchData();
    this.studentToEnroll = null;
  }

  autoDistribute() {
    if (this.selectedLevelId === 'all') {
      this.errorMessage = 'Please select a specific Level first.';
      return;
    }

    this.errorMessage = '';
    this.successMessage = '';
    this.isDistributing = true;

    const payload: any = {
      levelId: this.selectedLevelId,
      academicYearId: this.selectedYearId,
      strategy: this.selectedStrategy,
    };
    if (this.selectedStrategy === 'kmeans_geo') {
      payload.k = Number(this.clusterCount) || 4;
    }

    this.http.post('http://localhost:3000/api/admin/preview-distribution', payload, { headers: this.getHeaders() }).subscribe({
      next: (res: any) => {
        this.distributionResult = res;
        this.hasPreviewed = true;
        this.isDistributing = false;
        if (this.selectedStrategy === 'kmeans_geo') {
          this.showMap = true;
        }
        this.cdr.detectChanges();
        if (this.showMap) {
          setTimeout(() => this.renderMap(), 80);
        }
      },
      error: (err) => {
        console.error(err);
        this.errorMessage = err.error?.message || 'Error distributing students';
        this.isDistributing = false;
        this.cdr.detectChanges();
      },
    });
  }

  toggleMap() {
    this.showMap = !this.showMap;
    this.cdr.detectChanges();
    if (this.showMap && this.hasPreviewed) {
      setTimeout(() => this.renderMap(), 80);
    } else if (!this.showMap) {
      this.destroyMap();
    }
  }

  moveStudentToClass(student: any, fromClassroomId: string, toClassroomId: string) {
    if (!toClassroomId || fromClassroomId === toClassroomId) return;

    const sourceClass = this.distributionResult.find((c) => c.classroomId === fromClassroomId);
    const targetClass = this.distributionResult.find((c) => c.classroomId === toClassroomId);
    if (!sourceClass || !targetClass) return;

    sourceClass.students = sourceClass.students.filter((s: any) => s.id !== student.id);
    targetClass.students.push(student);

    this.recalculateClassStats(sourceClass);
    this.recalculateClassStats(targetClass);
    this.cdr.detectChanges();

    if (this.showMap) {
      this.renderMap();
    }
  }

  private recalculateClassStats(cls: any) {
    const total = cls.students.length;
    const sumAvg = cls.students.reduce((sum: number, s: any) => sum + (Number(s.average) || 0), 0);
    const males = cls.students.filter((s: any) => s.gender === 'MALE').length;
    const females = cls.students.filter((s: any) => s.gender === 'FEMALE').length;

    cls.stats = {
      avg: total > 0 ? (sumAvg / total).toFixed(2) : '0.00',
      males,
      females,
      total,
    };

    const geoPts = cls.students.filter((s: any) => s.latitude !== null && s.longitude !== null);
    cls.centroid =
      geoPts.length > 0
        ? {
            lat: geoPts.reduce((sum: number, s: any) => sum + s.latitude, 0) / geoPts.length,
            lng: geoPts.reduce((sum: number, s: any) => sum + s.longitude, 0) / geoPts.length,
          }
        : null;
  }

  confirmDistribution() {
    if (!this.hasPreviewed || this.distributionResult.length === 0 || this.isAssigning) return;

    const totalToAssign = this.distributionResult.reduce((sum, c) => sum + c.students.length, 0);
    if (totalToAssign === 0) {
      this.errorMessage = 'No students to assign.';
      return;
    }

    this.isAssigning = true;
    this.errorMessage = '';
    this.successMessage = '';

    const payload = {
      academicYearId: this.selectedYearId,
      assignments: this.distributionResult.map((cls) => ({
        classroomId: cls.classroomId,
        studentIds: cls.students.map((s: any) => s.id),
      })),
    };

    this.http.post('http://localhost:3000/api/admin/apply-distribution', payload, { headers: this.getHeaders() }).subscribe({
      next: (res: any) => {
        this.isAssigning = false;
        this.successMessage = res.message || `Assigned ${totalToAssign} students to classrooms!`;
        this.hasPreviewed = false;
        this.distributionResult = [];
        this.destroyMap();
        this.fetchData();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error(err);
        this.errorMessage = err.error?.message || 'Failed to assign classes';
        this.isAssigning = false;
        this.cdr.detectChanges();
      },
    });
  }

  getClusterColor(index: number): string {
    return this.clusterColors[index % this.clusterColors.length];
  }

  private destroyMap() {
    if (this.map) {
      this.map.remove();
      this.map = null;
      this.mapLayerGroup = null;
    }
  }

  private renderMap() {
    const container = document.getElementById('distributionMap');
    if (!container) return;

    if (!this.map) {
      this.map = L.map(container).setView([36.86, 10.19], 12);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
      }).addTo(this.map);
      this.mapLayerGroup = L.layerGroup().addTo(this.map);
    }

    this.mapLayerGroup?.clearLayers();
    const bounds: L.LatLngExpression[] = [];

    this.distributionResult.forEach((cls, idx) => {
      const color = this.getClusterColor(idx);

      for (const student of cls.students) {
        if (student.latitude !== null && student.longitude !== null) {
          const latlng: L.LatLngExpression = [student.latitude, student.longitude];
          bounds.push(latlng);

          L.circleMarker(latlng, {
            radius: 7,
            color: '#ffffff',
            weight: 2,
            fillColor: color,
            fillOpacity: 0.9,
          })
            .bindPopup(
              `<strong>${student.name}</strong><br>` +
                `Class: <b>${cls.name}</b><br>` +
                `Average: <b>${student.average}</b> | ${student.gender || ''}<br>` +
                `${student.city || ''} ${student.address ? '— ' + student.address : ''}`,
            )
            .addTo(this.mapLayerGroup!);
        }
      }

      if (cls.centroid) {
        const cLatLng: L.LatLngExpression = [cls.centroid.lat, cls.centroid.lng];
        L.circleMarker(cLatLng, {
          radius: 12,
          color,
          weight: 3,
          dashArray: '4 3',
          fillColor: color,
          fillOpacity: 0.25,
        })
          .bindPopup(`<strong>${cls.name} Center</strong><br>${cls.stats.total} students | Avg: ${cls.stats.avg}`)
          .addTo(this.mapLayerGroup!);
      }
    });

    if (bounds.length > 0) {
      this.map.fitBounds(L.latLngBounds(bounds), { padding: [30, 30] });
    }
    setTimeout(() => this.map?.invalidateSize(), 100);
  }
}

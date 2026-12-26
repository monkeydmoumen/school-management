import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '../../../../services/auth';

@Component({
  selector: 'app-admissions',
  standalone: true,
  imports: [CommonModule, FormsModule], // No EnrollModal needed here anymore
  templateUrl: './admissions.html',
  styleUrls: ['./admissions.css']
})
export class AdmissionsComponent implements OnInit {
  applications: any[] = [];
  isLoading = true;
  successMessage = '';

  isAdmissionsOpen = false;
  startDate = '';
  endDate = '';
  isUpdatingSettings = false;

  expandedAppId: string | null = null;
  isBulkApproving = false;

  constructor(private http: HttpClient, private authService: AuthService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.fetchApplications();
    this.fetchSchoolSettings();
  }

  getHeaders() {
    const token = this.authService.getToken();
    return new HttpHeaders().set('Authorization', `Bearer ${token}`);
  }

  fetchApplications() {
    this.http.get('http://localhost:3000/api/admin/admissions/applications', { headers: this.getHeaders() }).subscribe({
      next: (res: any) => {
        this.applications = res.filter((app: any) => app.status === 'PENDING');
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => { console.error(err); this.isLoading = false; }
    });
  }

  fetchSchoolSettings() {
    this.http.get('http://localhost:3000/api/admin/school-settings', { headers: this.getHeaders() }).subscribe({
      next: (res: any) => {
        this.isAdmissionsOpen = res.isAdmissionsOpen;
        if (res.admissionsStartDate) this.startDate = new Date(res.admissionsStartDate).toISOString().split('T')[0];
        if (res.admissionsEndDate) this.endDate = new Date(res.admissionsEndDate).toISOString().split('T')[0];
        this.cdr.detectChanges();
      },
      error: (err) => console.error(err)
    });
  }

  saveAdmissionsSettings() {
    this.isUpdatingSettings = true;
    this.successMessage = '';

    const payload = {
      isOpen: this.isAdmissionsOpen,
      startDate: this.startDate ? new Date(this.startDate).toISOString() : null,
      endDate: this.endDate ? new Date(this.endDate).toISOString() : null
    };

    this.http.post('http://localhost:3000/api/admin/toggle-admissions', payload, { headers: this.getHeaders() }).subscribe({
      next: () => {
        this.successMessage = 'Admissions settings updated successfully!';
        this.isUpdatingSettings = false;
        setTimeout(() => this.successMessage = '', 3000);
      },
      error: (err) => {
        console.error(err);
        this.isUpdatingSettings = false;
      }
    });
  }

  toggleRow(appId: string) {
    this.expandedAppId = this.expandedAppId === appId ? null : appId;
  }

  // Just approve! No enrollment here.
  approve(app: any) {
    this.http.post(`http://localhost:3000/api/admin/admissions/applications/${app.id}/approve`, {}, { headers: this.getHeaders() }).subscribe({
      next: (res: any) => {
        let msg = `Approved! Student Email: ${res.studentEmail} | Password: ${res.studentPassword}`;
        if (res.fatherEmail) {
          if (res.emailStatus?.sent) {
            msg += `\nEmail sent to father (${res.fatherEmail})${res.emailStatus.previewUrl ? ` — Test preview: ${res.emailStatus.previewUrl}` : ''}`;
          } else {
            msg += `\nWarning: Could not send email to ${res.fatherEmail} (${res.emailStatus?.error || 'SMTP error'})`;
          }
        }
        this.successMessage = msg;
        this.fetchApplications();
        this.cdr.detectChanges();
      },
      error: (err) => console.error(err)
    });
  }

  reject(app: any) {
    const notes = prompt(`Enter rejection reason for ${app.studentFirstName} ${app.studentLastName}:`);
    if (!notes || !notes.trim()) return;

    this.http
      .post(
        `http://localhost:3000/api/admin/admissions/applications/${app.id}/reject`,
        { notes: notes.trim() },
        { headers: this.getHeaders() },
      )
      .subscribe({
        next: () => {
          this.successMessage = `Rejected application for ${app.studentFirstName} ${app.studentLastName}.`;
          this.fetchApplications();
          this.cdr.detectChanges();
        },
        error: (err) => console.error(err),
      });
  }

  async approveAllPending() {
    if (this.applications.length === 0 || this.isBulkApproving) return;
    if (!confirm(`Approve all ${this.applications.length} pending application(s) and email credentials to fathers?`)) {
      return;
    }

    this.isBulkApproving = true;
    let approvedCount = 0;
    let emailedCount = 0;
    let lastPreviewUrl = '';

    for (const app of [...this.applications]) {
      try {
        const res: any = await this.http
          .post(`http://localhost:3000/api/admin/admissions/applications/${app.id}/approve`, {}, { headers: this.getHeaders() })
          .toPromise();
        approvedCount++;
        if (res?.emailStatus?.sent) {
          emailedCount++;
          if (res.emailStatus.previewUrl) lastPreviewUrl = res.emailStatus.previewUrl;
        }
      } catch (err) {
        console.error(`Failed approving ${app.studentFirstName} ${app.studentLastName}:`, err);
      }
    }

    this.isBulkApproving = false;
    this.successMessage = `Approved ${approvedCount} student(s). Sent ${emailedCount} parent email(s).` +
      (lastPreviewUrl ? `\nLatest Ethereal test preview: ${lastPreviewUrl}` : '');
    this.fetchApplications();
    this.cdr.detectChanges();
  }
}
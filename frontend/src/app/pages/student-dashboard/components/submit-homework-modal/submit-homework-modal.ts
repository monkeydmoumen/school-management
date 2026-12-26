import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../../../services/auth';

@Component({
  selector: 'app-submit-homework-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './submit-homework-modal.html',
  styleUrls: ['./submit-homework-modal.css']
})
export class SubmitHomeworkModalComponent {
  @Input() post: any;
  @Output() close = new EventEmitter<void>();
  @Output() submitWork = new EventEmitter<any>();

  content = '';
  selectedFile: File | null = null;
  isUploading = false;

  constructor(private http: HttpClient, private authService: AuthService) {}

  onFileSelected(event: any) {
    const file: File = event.target.files[0];
    if (file) this.selectedFile = file;
  }

  closeModal() { this.close.emit(); }

  onSubmit() {
    this.isUploading = true;
    const token = this.authService.getToken();
    const headers = { Authorization: `Bearer ${token}` };

    if (this.selectedFile) {
      const formData = new FormData();
      formData.append('file', this.selectedFile);

      this.http.post('http://localhost:3000/api/student/upload', formData, { headers }).subscribe({
        next: (res: any) => this.finalizeSubmission([res.url]),
        error: (err) => { console.error(err); this.isUploading = false; }
      });
    } else {
      this.finalizeSubmission([]);
    }
  }

  finalizeSubmission(attachments: string[]) {
    this.submitWork.emit({ content: this.content, attachments: attachments });
    this.isUploading = false;
  }
}
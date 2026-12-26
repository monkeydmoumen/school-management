import { Component, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../../../services/auth';

@Component({
  selector: 'app-create-post-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './create-post-modal.html',
  styleUrls: ['./create-post-modal.css']
})
export class CreatePostModalComponent implements OnInit {
  @Output() close = new EventEmitter<void>();
  @Output() submitPost = new EventEmitter<any>();

  postData = { title: '', description: '', type: 'HOMEWORK', dueAt: '', maxScore: 20 };
  activityTypes: string[] = [];
  
  selectedFile: File | null = null;
  isUploading = false;

  constructor(private http: HttpClient, private authService: AuthService) {}

  ngOnInit() {
    const token = this.authService.getToken();
    const headers = { Authorization: `Bearer ${token}` };
    // Fetch metadata for the dropdown
    this.http.get('http://localhost:3000/api/auth/metadata', { headers }).subscribe({
      next: (res: any) => this.activityTypes = res.activityTypes
    });
  }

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

      this.http.post('http://localhost:3000/api/teacher/upload', formData, { headers }).subscribe({
        next: (res: any) => this.finalizePost([res.url], headers),
        error: (err: any) => { // Added 'any' type here to fix error
          console.error(err);
          this.isUploading = false;
        }
      });
    } else {
      this.finalizePost([], headers);
    }
  }

  finalizePost(attachments: string[], headers: any) {
    const isCourse = this.postData.type === 'COURSE';
    const payload = {
      title: this.postData.title,
      description: this.postData.description,
      type: this.postData.type,
      dueAt: isCourse ? null : this.postData.dueAt || null,
      maxScore: isCourse ? null : Number(this.postData.maxScore) || 20,
      attachments: attachments,
    };
    this.submitPost.emit(payload);
    this.isUploading = false;
  }
}
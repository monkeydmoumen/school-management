import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../../../services/auth';

@Component({
  selector: 'app-grade-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './grade-modal.html',
  styleUrls: ['./grade-modal.css'],
})
export class GradeModalComponent implements OnInit {
  @Input() post: any;
  @Input() students: any[] = [];
  @Output() close = new EventEmitter<void>();
  @Output() saveGrades = new EventEmitter<any>();

  grades: any = {};

  ngOnInit() {
    this.students.forEach((student) => {
      const existingSub = this.post.submissions?.find((s: any) => s.studentId === student.studentId);
      this.grades[student.studentId] = {
        score: existingSub ? existingSub.score : null,
        feedback: existingSub ? existingSub.feedback : '',
      };
    });
  }

  closeModal() {
    this.close.emit();
  }

  onSubmit() {
    const formattedGrades = Object.keys(this.grades)
      .map((studentId) => ({
        studentId,
        score: this.grades[studentId].score,
        feedback: this.grades[studentId].feedback,
      }))
      .filter((g) => g.score !== null && g.score !== undefined && g.score !== '');

    this.saveGrades.emit({ activityId: this.post.id, grades: formattedGrades });
  }
}

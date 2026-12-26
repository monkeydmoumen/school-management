import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';

@Component({
  selector: 'app-subject-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './subject-card.html',
  styleUrls: ['./subject-card.css']
})
export class SubjectCardComponent {
  @Input() subject: any;

  constructor(private router: Router) {}

  enterSubject() {
    // Navigate to the subject feed using the assignment ID
    this.router.navigate(['/student/subject', this.subject.assignmentId]);
  }
}
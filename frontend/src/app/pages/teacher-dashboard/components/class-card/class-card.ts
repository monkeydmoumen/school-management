import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';

@Component({
  selector: 'app-class-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './class-card.html',
  styleUrls: ['./class-card.css']
})
export class ClassCardComponent {
  @Input() assignment: any;

  constructor(private router: Router) {}

  enterClass() {
    // Navigate to the class view using the assignment ID
    this.router.navigate(['/teacher/class', this.assignment.assignmentId]);
  }
}
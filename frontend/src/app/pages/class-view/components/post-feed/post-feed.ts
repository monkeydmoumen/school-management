import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-post-feed',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './post-feed.html',
  styleUrls: ['./post-feed.css']
})
export class PostFeedComponent {
  @Input() posts: any[] = [];
  @Output() gradeClicked = new EventEmitter<any>();

  onGradeClick(post: any) {
    this.gradeClicked.emit(post);
  }
}
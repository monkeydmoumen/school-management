import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common'; // <--- Add this
import { AuthService } from '../../../../services/auth';

@Component({
  selector: 'app-student-topbar',
  standalone: true,
  imports: [CommonModule], // <--- Add this here
  templateUrl: './student-topbar.html',
  styleUrls: ['./student-topbar.css']
})
export class StudentTopbarComponent {
  @Input() userName: string = '';
  @Input() studentNumber: string = '';

  constructor(private authService: AuthService) {}

  logout() { this.authService.logout(); }
}
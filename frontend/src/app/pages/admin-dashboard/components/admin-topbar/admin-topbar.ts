import { Component, Input } from '@angular/core';
import { AuthService } from '../../../../services/auth';

@Component({
  selector: 'app-admin-topbar',
  standalone: true,
  imports: [],
  templateUrl: './admin-topbar.html',
  styleUrls: ['./admin-topbar.css']
})
export class AdminTopbarComponent {
  @Input() userName: string = 'Admin';
  constructor(private authService: AuthService) {}
  logout() { this.authService.logout(); }
}
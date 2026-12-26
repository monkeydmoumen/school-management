import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AdminTopbarComponent } from './components/admin-topbar/admin-topbar';
import { AdminSidebarComponent } from './components/admin-sidebar/admin-sidebar';
import { AdminOverviewComponent } from './views/overview/overview';
import { AdmissionsComponent } from './views/admissions/admissions';
import { StudentsComponent } from './views/students/students';
import { TeachersComponent } from './views/teachers/teachers';
import { ClassroomsComponent } from './views/classrooms/classrooms';
import { UnassignedStudentsComponent } from './views/unassigned-students/unassigned-students';
import { AcademicsComponent } from './views/academics/academics';
import { ChatPanelComponent } from '../../components/chat-panel/chat-panel';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    AdminTopbarComponent,
    AdminSidebarComponent,
    AdminOverviewComponent,
    AdmissionsComponent,
    StudentsComponent,
    TeachersComponent,
    ClassroomsComponent,
    UnassignedStudentsComponent,
    AcademicsComponent,
    ChatPanelComponent,
  ],
  templateUrl: './admin-dashboard.html',
  styleUrls: ['./admin-dashboard.css'],
})
export class AdminDashboardComponent {
  currentTab = 'overview';
  onTabChange(tab: string) {
    this.currentTab = tab;
  }
}

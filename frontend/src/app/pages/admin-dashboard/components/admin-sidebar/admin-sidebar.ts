import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-admin-sidebar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-sidebar.html',
  styleUrls: ['./admin-sidebar.css'],
})
export class AdminSidebarComponent {
  @Input() activeTab = 'overview';
  @Output() tabChanged = new EventEmitter<string>();

  navItems = [
    { id: 'overview', label: 'Overview', icon: '📊' },
    { id: 'admissions', label: 'Admissions', icon: '📝' },
    { id: 'students', label: 'Students', icon: '🎓' },
    { id: 'unassigned', label: 'Unassigned & Divide', icon: '🧩' },
    { id: 'classrooms', label: 'Classrooms', icon: '🏫' },
    { id: 'academics', label: 'Levels, Years & Coeffs', icon: '📚' },
    { id: 'teachers', label: 'Teachers & Absences', icon: '👩‍🏫' },
    { id: 'chat', label: 'School Chat & Notices', icon: '💬' },
  ];

  changeTab(tab: string) {
    this.tabChanged.emit(tab);
  }
}

import { Routes } from '@angular/router';
import { LoginComponent } from './pages/login/login';
import { TeacherDashboardComponent } from './pages/teacher-dashboard/teacher-dashboard';
import { ClassViewComponent } from './pages/class-view/class-view';
import { StudentDashboardComponent } from './pages/student-dashboard/student-dashboard';
import { AdminDashboardComponent } from './pages/admin-dashboard/admin-dashboard';
import { AuthGuard } from './guards/auth-guard';
import { StudentSubjectViewComponent } from './pages/student-subject-view/student-subject-view';
import { PublicApplicationComponent } from './pages/public-application/public-application';

export const routes: Routes = [
  // PUBLIC ROUTES (Must be at the top)
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'apply/:slug', component: PublicApplicationComponent },

  // PROTECTED ROUTES
  { path: 'teacher', component: TeacherDashboardComponent, canActivate: [AuthGuard], data: { role: 'TEACHER' } },
  { path: 'teacher/class/:assignmentId', component: ClassViewComponent, canActivate: [AuthGuard], data: { role: 'TEACHER' } },
  { path: 'student', component: StudentDashboardComponent, canActivate: [AuthGuard], data: { role: 'STUDENT' } },
  { path: 'student/subject/:assignmentId', component: StudentSubjectViewComponent, canActivate: [AuthGuard], data: { role: 'STUDENT' } },
  { path: 'admin', component: AdminDashboardComponent, canActivate: [AuthGuard], data: { role: 'ADMIN' } },

  { path: '**', redirectTo: 'login' }
];
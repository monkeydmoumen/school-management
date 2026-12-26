import { Injectable } from '@angular/core';
import { CanActivate, ActivatedRouteSnapshot, RouterStateSnapshot, Router } from '@angular/router';
import { AuthService } from '../services/auth';

@Injectable({
  providedIn: 'root'
})
export class AuthGuard implements CanActivate {
  constructor(private authService: AuthService, private router: Router) {}

  canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
    const expectedRole = route.data['role'];
    const userRole = this.authService.getUserRole();
    
    console.log('Expected Role:', expectedRole);
    console.log('User Role:', userRole);

    if (!this.authService.isLoggedIn()) {
      console.log('Not logged in, redirecting to login');
      this.router.navigate(['/login']);
      return false;
    }

    const isAdminMatch = expectedRole === 'ADMIN' && (userRole === 'ADMIN' || userRole === 'SCHOOL_OWNER');
    if (expectedRole && expectedRole !== userRole && !isAdminMatch) {
      if (userRole === 'ADMIN' || userRole === 'SCHOOL_OWNER') this.router.navigate(['/admin']);
      else if (userRole === 'TEACHER') this.router.navigate(['/teacher']);
      else if (userRole === 'STUDENT') this.router.navigate(['/student']);
      return false;
    }

    return true;
  }
}
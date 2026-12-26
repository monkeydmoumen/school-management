import { Injectable, CanActivate, ExecutionContext, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('No token provided or wrong format');
    }

    const token = authHeader.split(' ')[1];
    
    try {
      // VERIFY THE TOKEN WITH THE SECRET
      const payload = await this.jwtService.verifyAsync(token, {
        secret: process.env.JWT_SECRET || 'super-secret-key-change-this',
      });
      
      console.log('Decoded Token:', payload);

      if (payload.role !== 'ADMIN' && payload.role !== 'SCHOOL_OWNER') {
        throw new ForbiddenException('You do not have admin permissions');
      }

      request.user = payload;
      return true;
    } catch (error: any) {
      console.log('JWT Error:', error.message);
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
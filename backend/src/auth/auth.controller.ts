import { Controller, Post, Body, HttpCode, HttpStatus, Get } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }
    
@Get('metadata')
getMetadata() {
  return {
    activityTypes: ['COURSE', 'EXAM', 'QUIZ', 'EXERCISE', 'HOMEWORK', 'PROJECT', 'LAB', 'PRESENTATION', 'OTHER']
  };
}
}
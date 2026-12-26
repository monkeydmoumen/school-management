import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { AdminModule } from './admin/admin.module';
import { AdmissionsModule } from './admissions/admissions.module';
import { StudentModule } from './student/student.module';
import { TeacherModule } from './teacher/teacher.module';
import { ChatModule } from './chat/chat.module';
@Module({
  imports: [PrismaModule, AuthModule, AdminModule, AdmissionsModule, StudentModule, TeacherModule, ChatModule],
  controllers: [],
  providers: [],
})
export class AppModule {}
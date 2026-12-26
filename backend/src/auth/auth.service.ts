import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async register(data: RegisterDto) {
    try {
      // 1. Check if user exists
      const existingUser = await this.prisma.user.findUnique({
        where: { email: data.email },
      });
      if (existingUser) {
        throw new ConflictException('Email already exists');
      }

      // 2. Hash password
      const hashedPassword = await bcrypt.hash(data.password, 10);

      // 3. Create School, User, Profile, and Membership in a single transaction
      const result = await this.prisma.$transaction(async (prisma) => {
        const schoolSlug = data.schoolName.toLowerCase().replace(/ /g, '-');
        let school = await prisma.school.findUnique({ where: { slug: schoolSlug } });
        
        if (!school) {
          school = await prisma.school.create({
            data: {
              name: data.schoolName,
              slug: schoolSlug,
            },
          });
        }

        const user = await prisma.user.create({
          data: {
            email: data.email,
            passwordHash: hashedPassword,
            profile: {
              create: {
                firstName: data.firstName,
                lastName: data.lastName,
              },
            },
          },
        });

        const membership = await prisma.schoolMembership.create({
          data: {
            userId: user.id,
            schoolId: school.id,
            role: data.role, // Ensure this matches the Enum exactly (ADMIN)
          },
        });

        return { user, membership, school };
      });

      return this.generateToken(result.user.id, result.user.email, result.membership.schoolId, result.membership.role);
    } catch (error) {
      console.error("🚨 REGISTRATION ERROR:", error); // <--- This will print the exact error in your terminal
      throw error;
    }
  }

  async login(data: LoginDto) {
    // 1. Find user
    const user = await this.prisma.user.findUnique({
      where: { email: data.email },
      include: { memberships: true }, 
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // 2. Check password
    const isPasswordValid = await bcrypt.compare(data.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // 3. Get their primary membership
    const membership = user.memberships[0];
    if (!membership) {
      throw new UnauthorizedException('User is not linked to any school');
    }

    // 4. Generate JWT
    return this.generateToken(user.id, user.email, membership.schoolId, membership.role);
  }

  private generateToken(userId: string, email: string, schoolId: string, role: string) {
    const payload = { sub: userId, email, schoolId, role };
    return {
      access_token: this.jwtService.sign(payload),
    };
  }
}
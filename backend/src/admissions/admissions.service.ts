import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ApplicationStatus, Gender } from '@prisma/client';

@Injectable()
export class AdmissionsService {
  constructor(private prisma: PrismaService) {}

  async getPublicFormData(schoolSlug: string) {
    const school = await this.prisma.school.findUnique({
      where: { slug: schoolSlug },
      include: { levels: { orderBy: { order: 'asc' } } },
    });

    if (!school) throw new NotFoundException('School not found');

    const now = new Date();
    let isOpen = school.isAdmissionsOpen;
    
    if (school.admissionsStartDate && school.admissionsEndDate) {
      if (now < school.admissionsStartDate || now > school.admissionsEndDate) {
        isOpen = false;
      }
    }

    return {
      schoolName: school.name,
      isOpen: isOpen,
      message: isOpen ? 'Admissions are open!' : 'Admissions are currently closed.',
      levels: school.levels.map(l => ({ id: l.id, name: l.name })),
    };
  }

  async submitApplication(schoolSlug: string, data: any) {
    const school = await this.prisma.school.findUnique({
      where: { slug: schoolSlug },
    });

    if (!school) throw new NotFoundException('School not found');
    
    if (!school.isAdmissionsOpen) {
      throw new BadRequestException('Admissions are currently closed.');
    }

    const academicYear = await this.prisma.academicYear.findFirst({
      where: { schoolId: school.id },
      orderBy: { startDate: 'desc' },
    });

    if (!academicYear) throw new BadRequestException('School has not set up an academic year yet');

    const existing = await this.prisma.studentApplication.findFirst({
      where: {
        schoolId: school.id,
        studentFirstName: data.studentFirstName,
        studentLastName: data.studentLastName,
        dateOfBirth: new Date(data.dateOfBirth),
        status: 'PENDING',
      },
    });

    if (existing) {
      throw new BadRequestException('An application for this student is already pending.');
    }

    return this.prisma.studentApplication.create({
      data: {
        schoolId: school.id,
        academicYearId: academicYear.id,
        requestedLevelId: data.requestedLevelId,
        
        studentFirstName: data.studentFirstName,
        studentLastName: data.studentLastName,
        dateOfBirth: new Date(data.dateOfBirth),
        gender: data.gender as Gender,
        nationality: data.nationality,
        bloodGroup: data.bloodGroup,
        studentPhotoUrl: data.studentPhotoUrl,
        birthCertificateUrl: data.birthCertificateUrl,
        
        previousSchoolName: data.previousSchoolName,
        previousLevelName: data.previousLevelName,
        previousYearAverage: data.previousYearAverage ? parseFloat(data.previousYearAverage) : null,
        
        fatherName: data.fatherName,
        fatherCin: data.fatherCin,
        fatherPhone: data.fatherPhone,
        fatherEmail: data.fatherEmail,
        fatherProfession: data.fatherProfession,
        
        motherName: data.motherName,
        motherCin: data.motherCin,
        motherPhone: data.motherPhone,
        motherEmail: data.motherEmail,
        motherProfession: data.motherProfession,

        guardianName: data.guardianName,
        guardianCin: data.guardianCin,
        guardianPhone: data.guardianPhone,
        guardianRelation: data.guardianRelation,

        allergies: data.allergies,
        medicalConditions: data.medicalConditions,
        doctorName: data.doctorName,
        doctorPhone: data.doctorPhone,
        
        address: data.address,
        city: data.city,
        stateProvince: data.stateProvince,
        postalCode: data.postalCode,
        latitude: data.latitude ? parseFloat(data.latitude) : null,
        longitude: data.longitude ? parseFloat(data.longitude) : null,
        status: 'PENDING',
      },
    });
  }

  async trackApplication(referenceNumber: string) {
    const application = await this.prisma.studentApplication.findUnique({
      where: { referenceNumber },
      select: {
        referenceNumber: true,
        studentFirstName: true,
        studentLastName: true,
        status: true,
        reviewNotes: true,
        createdAt: true,
      },
    });

    if (!application) throw new NotFoundException('Application not found');
    return application;
  }

  async submitApplicationsBulk(schoolSlug: string, dataArray: any[]) {
    const school = await this.prisma.school.findUnique({
      where: { slug: schoolSlug },
    });

    if (!school) throw new NotFoundException('School not found');

    if (!school.isAdmissionsOpen) {
      throw new BadRequestException('Admissions are currently closed.');
    }

    const academicYear = await this.prisma.academicYear.findFirst({
      where: { schoolId: school.id },
      orderBy: { startDate: 'desc' },
    });

    if (!academicYear) throw new BadRequestException('School has not set up an academic year yet');

    const recordsToCreate = dataArray.map((data) => ({
      schoolId: school.id,
      academicYearId: academicYear.id,
      requestedLevelId: data.requestedLevelId,
      studentFirstName: data.studentFirstName,
      studentLastName: data.studentLastName,
      dateOfBirth: new Date(data.dateOfBirth),
      gender: data.gender as Gender,
      nationality: data.nationality || null,
      bloodGroup: data.bloodGroup || null,
      previousSchoolName: data.previousSchoolName || null,
      previousLevelName: data.previousLevelName || null,
      previousYearAverage: data.previousYearAverage ? parseFloat(data.previousYearAverage) : null,
      fatherName: data.fatherName,
      fatherCin: data.fatherCin || null,
      fatherPhone: data.fatherPhone,
      fatherEmail: data.fatherEmail || null,
      fatherProfession: data.fatherProfession || null,
      motherName: data.motherName,
      motherCin: data.motherCin || null,
      motherPhone: data.motherPhone,
      motherEmail: data.motherEmail || null,
      motherProfession: data.motherProfession || null,
      address: data.address,
      city: data.city,
      stateProvince: data.stateProvince,
      postalCode: data.postalCode,
      latitude: data.latitude ? parseFloat(data.latitude) : null,
      longitude: data.longitude ? parseFloat(data.longitude) : null,
      status: ApplicationStatus.PENDING,
    }));

    return this.prisma.studentApplication.createMany({
      data: recordsToCreate,
      skipDuplicates: true, 
    });
  }
}
-- AlterTable
ALTER TABLE "School" ADD COLUMN     "admissionsEndDate" TIMESTAMP(3),
ADD COLUMN     "admissionsStartDate" TIMESTAMP(3),
ADD COLUMN     "isAdmissionsOpen" BOOLEAN NOT NULL DEFAULT false;

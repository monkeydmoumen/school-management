/*
  Warnings:

  - You are about to drop the column `parentEmail` on the `StudentApplication` table. All the data in the column will be lost.
  - You are about to drop the column `parentName` on the `StudentApplication` table. All the data in the column will be lost.
  - You are about to drop the column `parentPhone` on the `StudentApplication` table. All the data in the column will be lost.
  - You are about to drop the column `photoUrl` on the `StudentApplication` table. All the data in the column will be lost.
  - You are about to drop the column `relationship` on the `StudentApplication` table. All the data in the column will be lost.
  - Added the required column `address` to the `StudentApplication` table without a default value. This is not possible if the table is not empty.
  - Added the required column `fatherName` to the `StudentApplication` table without a default value. This is not possible if the table is not empty.
  - Added the required column `fatherPhone` to the `StudentApplication` table without a default value. This is not possible if the table is not empty.
  - Added the required column `motherName` to the `StudentApplication` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "StudentApplication" DROP COLUMN "parentEmail",
DROP COLUMN "parentName",
DROP COLUMN "parentPhone",
DROP COLUMN "photoUrl",
DROP COLUMN "relationship",
ADD COLUMN     "address" TEXT NOT NULL,
ADD COLUMN     "fatherCin" TEXT,
ADD COLUMN     "fatherEmail" TEXT,
ADD COLUMN     "fatherName" TEXT NOT NULL,
ADD COLUMN     "fatherPhone" TEXT NOT NULL,
ADD COLUMN     "motherCin" TEXT,
ADD COLUMN     "motherEmail" TEXT,
ADD COLUMN     "motherName" TEXT NOT NULL,
ADD COLUMN     "motherPhone" TEXT,
ADD COLUMN     "previousLevelName" TEXT,
ADD COLUMN     "previousSchoolName" TEXT,
ADD COLUMN     "previousYearAverage" DOUBLE PRECISION,
ADD COLUMN     "studentPhotoUrl" TEXT;

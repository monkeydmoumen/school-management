-- AlterTable
ALTER TABLE "Teacher" ADD COLUMN     "bio" TEXT,
ADD COLUMN     "officeLocation" TEXT,
ADD COLUMN     "phone" TEXT;

-- CreateTable
CREATE TABLE "_TeacherSpecializations" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_TeacherSpecializations_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_TeacherSpecializations_B_index" ON "_TeacherSpecializations"("B");

-- AddForeignKey
ALTER TABLE "_TeacherSpecializations" ADD CONSTRAINT "_TeacherSpecializations_A_fkey" FOREIGN KEY ("A") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TeacherSpecializations" ADD CONSTRAINT "_TeacherSpecializations_B_fkey" FOREIGN KEY ("B") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

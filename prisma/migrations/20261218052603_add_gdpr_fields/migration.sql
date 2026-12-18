-- AlterTable
ALTER TABLE "drivers" ALTER COLUMN "licenseNo" DROP NOT NULL;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "anonymizedAt" TIMESTAMP(3),
ALTER COLUMN "name" DROP NOT NULL,
ALTER COLUMN "email" DROP NOT NULL,
ALTER COLUMN "passwordHash" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "users_anonymizedAt_idx" ON "users"("anonymizedAt");

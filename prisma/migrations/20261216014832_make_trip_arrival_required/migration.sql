/*
  Warnings:

  - Made the column `arrivalAt` on table `trips` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "trips" ALTER COLUMN "arrivalAt" SET NOT NULL;

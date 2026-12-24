-- AlterTable
ALTER TABLE "Session" ADD COLUMN "endedAt" DATETIME;

-- Sessions from before this feature are finished, but nobody recorded when.
-- endedAt equal to date means "ended, duration unknown".
UPDATE "Session" SET "endedAt" = "date";

-- AlterTable
ALTER TABLE "Task" ADD COLUMN "dependsOnTaskIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

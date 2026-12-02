-- Solo or couple: how many runners one entry in an option is. Additive: one
-- integer column, and the default makes every option that exists today solo.

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "groupSize" INTEGER NOT NULL DEFAULT 1;

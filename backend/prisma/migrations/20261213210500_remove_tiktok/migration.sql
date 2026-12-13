-- Remove TikTok support: delete TikTok metadata rows, drop OAuth tables, narrow the Platform enum.
DELETE FROM "Video" WHERE "platform" = 'tiktok';

-- AlterEnum
BEGIN;
CREATE TYPE "Platform_new" AS ENUM ('youtube');
ALTER TABLE "Video" ALTER COLUMN "platform" TYPE "Platform_new" USING ("platform"::text::"Platform_new");
ALTER TYPE "Platform" RENAME TO "Platform_old";
ALTER TYPE "Platform_new" RENAME TO "Platform";
DROP TYPE "public"."Platform_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "OAuthState" DROP CONSTRAINT "OAuthState_userId_fkey";

-- DropForeignKey
ALTER TABLE "TikTokAccount" DROP CONSTRAINT "TikTokAccount_userId_fkey";

-- DropTable
DROP TABLE "OAuthState";

-- DropTable
DROP TABLE "TikTokAccount";


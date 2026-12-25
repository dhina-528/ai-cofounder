-- AlterTable
ALTER TABLE "ChannelIntegration"
ADD COLUMN "geminiApiKeyEncrypted" TEXT NOT NULL DEFAULT '',
ADD COLUMN "openaiApiKeyEncrypted" TEXT NOT NULL DEFAULT '',
ADD COLUMN "anthropicApiKeyEncrypted" TEXT NOT NULL DEFAULT '',
ADD COLUMN "geminiKeyHint" TEXT NOT NULL DEFAULT '',
ADD COLUMN "openaiKeyHint" TEXT NOT NULL DEFAULT '',
ADD COLUMN "anthropicKeyHint" TEXT NOT NULL DEFAULT '';

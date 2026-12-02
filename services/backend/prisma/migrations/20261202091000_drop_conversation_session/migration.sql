-- DropForeignKey
ALTER TABLE "ConversationSession" DROP CONSTRAINT "ConversationSession_applicationId_fkey";

-- DropForeignKey
ALTER TABLE "Message" DROP CONSTRAINT "Message_conversationSessionId_fkey";

-- AlterTable
ALTER TABLE "Message" DROP COLUMN "conversationSessionId";

-- DropTable
DROP TABLE "ConversationSession";


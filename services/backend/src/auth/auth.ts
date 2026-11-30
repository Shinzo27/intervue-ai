import 'dotenv/config';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { organization } from 'better-auth/plugins';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { ac, owner, admin, recruiter, interviewer } from './permissions';
import { invitationEmail } from './invitation-email';
import { createNotificationTransport } from '../notifications/notification-transport';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });
const notifications = createNotificationTransport();

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),

  baseURL: process.env.BACKEND_URL ?? 'http://localhost:3000',

  // Comma-separated list; the dashboard (3002) and marketing site (3001)
  // both need to be trusted origins.
  trustedOrigins: (process.env.FRONTEND_URL ?? 'http://localhost:3001')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),

  emailAndPassword: {
    enabled: true,
  },

  plugins: [
    organization({
      allowUserToCreateOrganization: () => true,
      // The invitation is saved before this runs. If delivery fails it stays
      // pending and its link can still be copied from the Team screen, so a
      // mail outage never blocks inviting someone.
      sendInvitationEmail: async (data) => {
        try {
          await notifications.send(invitationEmail(data));
        } catch (error) {
          console.error(
            `[auth] invitation email to ${data.email} failed:`,
            error instanceof Error ? error.message : error,
          );
        }
      },
      ac,
      roles: {
        owner,
        admin,
        recruiter,
        interviewer,
      },
    }),
  ],
});

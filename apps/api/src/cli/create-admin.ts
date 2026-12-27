/**
 * ONE-TIME CLI BOOTSTRAP FOR FIRST ADMIN ACCOUNT.
 * Never exposes public admin signup or default passwords.
 *
 * Usage (set env vars securely — never paste live passwords into chat):
 *   ADMIN_EMAIL=owner@yourdomain.in ADMIN_NAME="Owner" ADMIN_PHONE="+91..." ADMIN_PASSWORD="..." npm run create-admin --workspace=@zevora/api
 */
import * as argon2 from 'argon2';
import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import { CryptoService } from '../common/crypto.service';

async function run() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const name = process.env.ADMIN_NAME?.trim();
  const phone = process.env.ADMIN_PHONE?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !name || !phone || !password) {
    console.error('Missing required env vars: ADMIN_EMAIL, ADMIN_NAME, ADMIN_PHONE, ADMIN_PASSWORD');
    process.exit(1);
  }

  const crypto = new CryptoService();
  const strengthErr = crypto.validatePasswordStrength(password, email);
  if (strengthErr) {
    console.error('Weak password:', strengthErr);
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      console.error('A user with this email already exists. Aborting.');
      process.exit(1);
    }
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
    const admin = await prisma.user.create({
      data: {
        name,
        email,
        phoneEnc: crypto.encryptField(phone),
        passwordHash,
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
        isAdultConfirmed: true,
        totpEnabled: false, // Mandatory setup forced on first login
      },
    });
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        actorRole: 'SYSTEM_CLI',
        action: 'admin.bootstrapped',
        resourceType: 'user',
        resourceId: admin.id,
      },
    });
    console.log(`Admin account created (${admin.id}). Complete 2FA setup on first login.`);
  } finally {
    await prisma.$disconnect();
  }
}

void run();

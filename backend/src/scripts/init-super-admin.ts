import dotenv from 'dotenv';
import type { PrismaClient } from '@prisma/client';
import { validateNewPassword } from '../domain/password.js';
import { isValidPhone, normalizePhone } from '../domain/phone.js';
import { createPrismaClient } from '../infrastructure/prisma.js';
import { hashPassword } from '../infrastructure/security.js';

dotenv.config();

export async function initializeSuperAdmin(
  prisma: PrismaClient,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ accountId: string; phone: string }> {
  const rawPhone = env.SUPER_ADMIN_PHONE ?? '';
  const rawPassword = env.SUPER_ADMIN_INITIAL_PASSWORD ?? '';
  const fullName = (env.SUPER_ADMIN_FULL_NAME ?? 'Super Admin').trim() || 'Super Admin';

  if (!isValidPhone(rawPhone)) {
    throw new Error('SUPER_ADMIN_PHONE manquant ou invalide.');
  }
  const pwdCheck = validateNewPassword(rawPassword);
  if (!pwdCheck.valid) {
    throw new Error('SUPER_ADMIN_INITIAL_PASSWORD manquant ou non conforme.');
  }

  const phone = normalizePhone(rawPhone);

  const existingSuperAdmin = await prisma.account.findFirst({
    where: { accountType: 'super_admin' },
    select: { id: true },
  });
  if (existingSuperAdmin) {
    throw new Error('Un compte super admin existe déjà.');
  }

  const existingPhone = await prisma.account.findUnique({
    where: { phone },
    select: { id: true },
  });
  if (existingPhone) {
    throw new Error('Le numéro de téléphone fourni est déjà utilisé.');
  }

  const passwordHash = await hashPassword(rawPassword);
  const created = await prisma.account.create({
    data: {
      dahiraId: null,
      accountType: 'super_admin',
      fullName,
      phone,
      passwordHash,
      mustChangePassword: true,
      isActive: true,
    },
    select: { id: true, phone: true },
  });

  return { accountId: created.id, phone: created.phone };
}

// Execute when run directly as CLI script
const isDirectRun =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith('init-super-admin.ts') ||
    process.argv[1].endsWith('init-super-admin.js'));

if (isDirectRun) {
  const prisma = createPrismaClient();
  initializeSuperAdmin(prisma)
    .then((result) => {
      console.log(`Super admin initialisé avec succès (identifiant : ${result.phone}).`);
      return prisma.$disconnect();
    })
    .catch(async (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Erreur inconnue.';
      console.error(`Échec d'initialisation du super admin : ${msg}`);
      await prisma.$disconnect();
      process.exit(1);
    });
}

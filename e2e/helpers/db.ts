import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const BACKEND_DIR = path.join(ROOT_DIR, 'backend');

function parseEnvFile(filePath: string): Record<string, string> {
  const vars: Record<string, string> = {};
  if (!fs.existsSync(filePath)) return vars;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

export function getTestDatabaseUrl(): string {
  const backendEnv = parseEnvFile(path.join(BACKEND_DIR, '.env'));
  const testDbUrl = process.env.TEST_DATABASE_URL || backendEnv.TEST_DATABASE_URL;
  const devDbUrl = backendEnv.DATABASE_URL;

  if (!testDbUrl) {
    throw new Error('TEST_DATABASE_URL est manquant (refus d’utiliser DATABASE_URL).');
  }
  if (devDbUrl && testDbUrl === devDbUrl) {
    throw new Error('TEST_DATABASE_URL est identique à DATABASE_URL : arrêt par sécurité.');
  }
  if (!testDbUrl.includes('test')) {
    throw new Error('TEST_DATABASE_URL doit pointer vers une base de test dédiée.');
  }
  return testDbUrl;
}

const requireFromBackend = createRequire(path.join(BACKEND_DIR, 'package.json'));
const { PrismaClient } = requireFromBackend('@prisma/client') as {
  PrismaClient: new (opts?: { datasources?: { db?: { url: string } } }) => any;
};

let prismaSingleton: any = null;

function getPrisma() {
  if (!prismaSingleton) {
    prismaSingleton = new PrismaClient({
      datasources: {
        db: { url: getTestDatabaseUrl() },
      },
    });
  }
  return prismaSingleton;
}

export async function resetTestDatabase(): Promise<void> {
  const prisma = getPrisma();
  await prisma.$transaction([
    prisma.activityLog.deleteMany(),
    prisma.eventParticipant.deleteMany(),
    prisma.collectionPayment.deleteMany(),
    prisma.collectionParticipant.deleteMany(),
    prisma.diayanteDonation.deleteMany(),
    prisma.diayanteCampaign.deleteMany(),
    prisma.collection.deleteMany(),
    prisma.event.deleteMany(),
    prisma.sassPaymentAllocation.deleteMany(),
    prisma.sassPayment.deleteMany(),
    prisma.sassExemption.deleteMany(),
    prisma.cashEntry.deleteMany({ where: { reversalOfEntryId: { not: null } } }),
    prisma.cashEntry.deleteMany(),
    prisma.sassMonthlyRate.deleteMany(),
    prisma.sassConfig.deleteMany(),
    prisma.roleAssignment.deleteMany(),
    prisma.rolePermission.deleteMany(),
    prisma.role.deleteMany(),
    prisma.dahiraStatusEvent.deleteMany(),
    prisma.session.deleteMany(),
    prisma.member.deleteMany(),
    prisma.account.deleteMany(),
    prisma.dahira.deleteMany(),
    prisma.registrationRateRecord.deleteMany(),
    prisma.loginAttempt.deleteMany(),
    prisma.loginBlock.deleteMany(),
  ]);
}

export async function backdateSassConfig(
  dahiraId: string,
  fromMonth: string,
  targetMonth: string,
): Promise<void> {
  const prisma = getPrisma();
  await prisma.$transaction([
    prisma.sassConfig.update({
      where: { dahiraId },
      data: { firstConfiguredMonth: targetMonth },
    }),
    prisma.sassMonthlyRate.updateMany({
      where: { dahiraId, effectiveFromMonth: fromMonth },
      data: { effectiveFromMonth: targetMonth },
    }),
  ]);
}

export async function countMembersByDahira(dahiraId: string): Promise<number> {
  const prisma = getPrisma();
  return prisma.member.count({ where: { dahiraId } });
}

export async function getCashEntryById(entryId: string) {
  const prisma = getPrisma();
  return prisma.cashEntry.findUnique({ where: { id: entryId } });
}

export async function getDahiraStatusEvents(dahiraId: string) {
  const prisma = getPrisma();
  return prisma.dahiraStatusEvent.findMany({
    where: { dahiraId },
    orderBy: { createdAt: 'asc' },
  });
}

export async function getAccountByPhone(phone: string) {
  const prisma = getPrisma();
  return prisma.account.findUnique({
    where: { phone },
    select: {
      id: true,
      phone: true,
      accountType: true,
      passwordHash: true,
      mustChangePassword: true,
      isActive: true,
    },
  });
}

export async function expireLoginBlock(phone: string): Promise<void> {
  const prisma = getPrisma();
  await prisma.loginBlock.update({
    where: { phone },
    data: { blockedUntil: new Date(Date.now() - 1000) },
  });
}

export function runInitSuperAdminCli(envOverrides: {
  SUPER_ADMIN_PHONE: string;
  SUPER_ADMIN_INITIAL_PASSWORD: string;
  SUPER_ADMIN_FULL_NAME?: string;
}): { exitCode: number; stdout: string; stderr: string } {
  const tsxBin = path.join(BACKEND_DIR, 'node_modules', '.bin', 'tsx');
  const scriptPath = path.join(BACKEND_DIR, 'src', 'scripts', 'init-super-admin.ts');
  const testDbUrl = getTestDatabaseUrl();

  const res = spawnSync(tsxBin, [scriptPath], {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      DATABASE_URL: testDbUrl,
      TEST_DATABASE_URL: testDbUrl,
      SUPER_ADMIN_PHONE: envOverrides.SUPER_ADMIN_PHONE,
      SUPER_ADMIN_INITIAL_PASSWORD: envOverrides.SUPER_ADMIN_INITIAL_PASSWORD,
      SUPER_ADMIN_FULL_NAME: envOverrides.SUPER_ADMIN_FULL_NAME ?? 'Admin Plateforme',
    },
    encoding: 'utf8',
    timeout: 20_000,
  });

  return {
    exitCode: res.status ?? 1,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? '',
  };
}

export async function disconnectDb(): Promise<void> {
  if (prismaSingleton) {
    await prismaSingleton.$disconnect();
    prismaSingleton = null;
  }
}

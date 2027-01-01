import type { Express } from 'express';
import type { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { expect } from 'vitest';
import { createApp } from '../../../src/app.js';
import { loadConfig } from '../../../src/infrastructure/config.js';
import { createPrismaClient } from '../../../src/infrastructure/prisma.js';

export const TEST_DB_URL = process.env.TEST_DATABASE_URL;

export interface MemberFixture {
  agent: request.Agent;
  memberId: string;
  phone: string;
  fullName: string;
}

export interface DahiraFixture {
  dahiraId: string;
  chef: {
    agent: request.Agent;
    memberId: string;
    accountId: string;
  };
  treasurer: MemberFixture;
  secretary: MemberFixture;
  member1: MemberFixture;
  member2: MemberFixture;
  disabledMember: {
    memberId: string;
    phone: string;
    fullName: string;
  };
}

export function createLot3TestContext() {
  const prisma = createPrismaClient(TEST_DB_URL);
  const config = {
    ...loadConfig(),
    cookieSecure: false,
  };
  let app: Express;

  return {
    prisma,
    getApp: () => app,
    init: async () => {
      await prisma.$connect();
      app = createApp(prisma, config);
    },
    reset: async () => {
      await resetLot3Database(prisma);
    },
    teardown: async () => {
      await resetLot3Database(prisma);
      await prisma.$disconnect();
    },
  };
}

export async function resetLot3Database(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction([
    prisma.activityLog.deleteMany(),
    prisma.eventParticipant.deleteMany(),
    prisma.collectionPayment.deleteMany(),
    prisma.collectionParticipant.deleteMany(),
    prisma.collection.deleteMany(),
    prisma.event.deleteMany(),
    prisma.diayanteDonation.deleteMany(),
    prisma.diayanteCampaign.deleteMany(),
    prisma.sassPaymentAllocation.deleteMany(),
    prisma.sassPayment.deleteMany(),
    prisma.sassExemption.deleteMany(),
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

export async function registerDahira(
  app: Express,
  opts: { name: string; city: string; fullName: string; phone: string; ip: string },
) {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/v1/auth/registrations')
    .set('X-Forwarded-For', opts.ip)
    .send({
      name: opts.name,
      city: opts.city,
      fullName: opts.fullName,
      phone: opts.phone,
      password: 'Secret2026!',
    });
  expect(res.status).toBe(201);
  return {
    agent,
    dahiraId: res.body.dahira.id as string,
    memberId: res.body.member.id as string,
    accountId: res.body.account.id as string,
  };
}

export async function createActiveMember(
  app: Express,
  chefAgent: request.Agent,
  opts: { fullName: string; phone: string },
): Promise<MemberFixture> {
  const createRes = await chefAgent.post('/api/v1/members').send(opts);
  expect(createRes.status).toBe(201);
  const memberId = createRes.body.member.id as string;
  const tempPassword = createRes.body.temporaryPassword as string;

  const agent = request.agent(app);
  const loginRes = await agent.post('/api/v1/auth/sessions').send({
    phone: opts.phone,
    password: tempPassword,
  });
  expect(loginRes.status).toBe(200);

  const changeRes = await agent.post('/api/v1/auth/password/change').send({
    currentPassword: tempPassword,
    newPassword: 'MemberPass2026!',
  });
  expect(changeRes.status).toBe(204);

  return { agent, memberId, phone: opts.phone, fullName: opts.fullName };
}

export async function createDisabledMember(
  chefAgent: request.Agent,
  opts: { fullName: string; phone: string },
) {
  const createRes = await chefAgent.post('/api/v1/members').send(opts);
  expect(createRes.status).toBe(201);
  const memberId = createRes.body.member.id as string;

  const disableRes = await chefAgent
    .patch(`/api/v1/members/${memberId}/status`)
    .send({ status: 'disabled' });
  expect(disableRes.status).toBe(200);

  return { memberId, phone: opts.phone, fullName: opts.fullName };
}

export async function createRoleAndAssign(
  chefAgent: request.Agent,
  name: string,
  permissions: string[],
  memberId: string,
): Promise<string> {
  const roleRes = await chefAgent.post('/api/v1/roles').send({ name, permissions });
  expect(roleRes.status).toBe(201);
  const roleId = roleRes.body.role.id as string;

  const assignRes = await chefAgent.put(`/api/v1/roles/${roleId}/members/${memberId}`);
  expect(assignRes.status).toBe(204);
  return roleId;
}

export async function setupLot3Dahira(
  app: Express,
  opts: { prefix: string; phonePrefix: string; ip: string },
): Promise<DahiraFixture> {
  const chef = await registerDahira(app, {
    name: `Dahira ${opts.prefix}`,
    city: 'Dakar',
    fullName: `Chef ${opts.prefix}`,
    phone: `${opts.phonePrefix}01`,
    ip: opts.ip,
  });

  const treasurer = await createActiveMember(app, chef.agent, {
    fullName: `Trésorier ${opts.prefix}`,
    phone: `${opts.phonePrefix}02`,
  });
  await createRoleAndAssign(chef.agent, 'Trésorier Lot3', ['finances:manage'], treasurer.memberId);

  const secretary = await createActiveMember(app, chef.agent, {
    fullName: `Secrétaire ${opts.prefix}`,
    phone: `${opts.phonePrefix}03`,
  });
  await createRoleAndAssign(chef.agent, 'Secrétaire Lot3', ['members:manage'], secretary.memberId);

  const member1 = await createActiveMember(app, chef.agent, {
    fullName: `Membre Un ${opts.prefix}`,
    phone: `${opts.phonePrefix}04`,
  });
  const member2 = await createActiveMember(app, chef.agent, {
    fullName: `Membre Deux ${opts.prefix}`,
    phone: `${opts.phonePrefix}05`,
  });
  const disabledMember = await createDisabledMember(chef.agent, {
    fullName: `Membre Désactivé ${opts.prefix}`,
    phone: `${opts.phonePrefix}06`,
  });

  return {
    dahiraId: chef.dahiraId,
    chef: { agent: chef.agent, memberId: chef.memberId, accountId: chef.accountId },
    treasurer,
    secretary,
    member1,
    member2,
    disabledMember,
  };
}

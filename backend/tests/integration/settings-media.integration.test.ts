import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createActiveMember,
  createLot3TestContext,
  createRoleAndAssign,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

function makePng(size = 128): Buffer {
  const buf = Buffer.alloc(size);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  buf.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  return buf;
}

function makeJpeg(size = 128): Buffer {
  const buf = Buffer.alloc(size);
  buf.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10], 0);
  return buf;
}

function makeWebp(size = 128): Buffer {
  const buf = Buffer.alloc(size);
  buf.set([0x52, 0x49, 0x46, 0x46], 0);
  buf.writeUInt32LE(size - 8, 4);
  buf.set([0x57, 0x45, 0x42, 0x50], 8);
  return buf;
}

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — Lot 4 Paramètres, Logo & Photos Membres (L4-08, Q4, RM-22)', () => {
  const ctx = createLot3TestContext();

  beforeAll(async () => { await ctx.init(); });
  beforeEach(async () => { await ctx.reset(); });
  afterAll(async () => { await ctx.teardown(); });

  it('L4-08, RM-22: Dieuwrigne reads/updates settings, rejects invalid inputs, and blocks all non-Dieuwrigne roles', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, {
      prefix: 'SetA',
      phonePrefix: '7764000',
      ip: '198.51.100.64',
    });

    // Adjoint has ALL 4 delegated permissions but is still NOT Dieuwrigne (RM-22)
    const adjoint = await createActiveMember(app, dahira.chef.agent, {
      fullName: 'Adjoint SetA',
      phone: '776400009',
    });
    await createRoleAndAssign(
      dahira.chef.agent,
      'Adjoint Complet',
      ['members:manage', 'finances:manage', 'events:manage', 'lessons:manage'],
      adjoint.memberId,
    );

    const getRes = await dahira.chef.agent.get('/api/v1/dahira/settings');
    expect(getRes.status).toBe(200);
    expect(getRes.headers['cache-control']).toBe('no-store');
    expect(getRes.body.settings).toMatchObject({
      id: dahira.dahiraId,
      name: 'Dahira SetA',
      city: 'Dakar',
      address: null,
      description: null,
      hasLogo: false,
      logoUpdatedAt: null,
    });

    const patchRes = await dahira.chef.agent.patch('/api/v1/dahira/settings').send({
      name: 'Dahira Touba Plateau',
      city: 'Touba',
      address: 'Avenue Cheikh Anta Diop',
      description: 'Dahira des étudiants',
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.headers['cache-control']).toBe('no-store');
    expect(patchRes.body.settings).toMatchObject({
      name: 'Dahira Touba Plateau',
      city: 'Touba',
      address: 'Avenue Cheikh Anta Diop',
      description: 'Dahira des étudiants',
    });

    // Invalid updates -> 400 VALIDATION_ERROR
    for (const bad of [{}, { name: '' }, { name: '   ' }, { city: '' }, { city: '   ' }]) {
      const r = await dahira.chef.agent.patch('/api/v1/dahira/settings').send(bad);
      expect(r.status).toBe(400);
      expect(r.body.code).toBe('VALIDATION_ERROR');
    }

    // Non-Dieuwrigne (including Adjoint with all perms) -> 403 FORBIDDEN on settings & logo writes
    const png = makePng(128);
    for (const agent of [adjoint.agent, dahira.treasurer.agent, dahira.secretary.agent, dahira.member1.agent]) {
      expect((await agent.get('/api/v1/dahira/settings')).status).toBe(403);
      expect((await agent.patch('/api/v1/dahira/settings').send({ name: 'Hack' })).status).toBe(403);
      expect((await agent.put('/api/v1/dahira/logo').set('Content-Type', 'image/png').send(png)).status).toBe(403);
      expect((await agent.delete('/api/v1/dahira/logo')).status).toBe(403);
    }
  });

  it('L4-08, Q4: validates PNG/JPEG/WebP magic bytes, rejects SVG/spoofed/oversized, serves nosniff private no-store, and propagates flags without touching QR', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, {
      prefix: 'MedA',
      phonePrefix: '7765000',
      ip: '198.51.100.65',
    });

    // Initially no logo or photo -> 404 with Cache-Control: no-store
    const noLogoRes = await dahira.member1.agent.get('/api/v1/dahira/logo');
    expect(noLogoRes.status).toBe(404);
    expect(noLogoRes.headers['cache-control']).toBe('no-store');
    const noPhotoRes = await dahira.member1.agent.get(`/api/v1/members/${dahira.member1.memberId}/photo`);
    expect(noPhotoRes.status).toBe(404);
    expect(noPhotoRes.headers['cache-control']).toBe('no-store');

    // Reject malicious / invalid files on both logo & member photo -> 400 INVALID_IMAGE
    const invalidFiles: Array<{ mime: string; payload: Buffer }> = [
      { mime: 'image/svg+xml', payload: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') },
      { mime: 'application/pdf', payload: Buffer.from('%PDF-1.7 fake') },
      { mime: 'image/png', payload: Buffer.from('plain text masquerading as png') },
      { mime: 'image/png', payload: makeJpeg(64) }, // MIME mismatch
      { mime: 'image/jpeg', payload: Buffer.from('<!DOCTYPE html><script>alert(1)</script>') },
    ];
    for (const bad of invalidFiles) {
      const rLogo = await dahira.chef.agent.put('/api/v1/dahira/logo').set('Content-Type', bad.mime).send(bad.payload);
      expect(rLogo.status).toBe(400);
      expect(rLogo.body.code).toBe('INVALID_IMAGE');

      const rPhoto = await dahira.secretary.agent
        .put(`/api/v1/members/${dahira.member1.memberId}/photo`)
        .set('Content-Type', bad.mime)
        .send(bad.payload);
      expect(rPhoto.status).toBe(400);
      expect(rPhoto.body.code).toBe('INVALID_IMAGE');
    }

    // Reject > 512 KiB -> 413 IMAGE_TOO_LARGE
    const oversizedPng = makePng(512 * 1024 + 1);
    const bigLogo = await dahira.chef.agent.put('/api/v1/dahira/logo').set('Content-Type', 'image/png').send(oversizedPng);
    expect(bigLogo.status).toBe(413);
    expect(bigLogo.body.code).toBe('IMAGE_TOO_LARGE');

    const bigPhoto = await dahira.secretary.agent
      .put(`/api/v1/members/${dahira.member1.memberId}/photo`)
      .set('Content-Type', 'image/png')
      .send(oversizedPng);
    expect(bigPhoto.status).toBe(413);
    expect(bigPhoto.body.code).toBe('IMAGE_TOO_LARGE');

    // Valid PNG, JPEG, WebP uploads & secure binary read with headers
    const samples: Array<{ mime: string; bytes: Buffer }> = [
      { mime: 'image/png', bytes: makePng(256) },
      { mime: 'image/jpeg', bytes: makeJpeg(256) },
      { mime: 'image/webp', bytes: makeWebp(256) },
    ];
    for (const sample of samples) {
      const upLogo = await dahira.chef.agent.put('/api/v1/dahira/logo').set('Content-Type', sample.mime).send(sample.bytes);
      expect(upLogo.status).toBe(200);
      expect(upLogo.headers['cache-control']).toBe('no-store');
      expect(upLogo.body).toMatchObject({ hasLogo: true, logoMimeType: sample.mime });
      expect(upLogo.body.logoUpdatedAt).toBeTruthy();

      const getLogo = await dahira.member1.agent.get('/api/v1/dahira/logo');
      expect(getLogo.status).toBe(200);
      expect(getLogo.headers['content-type']).toContain(sample.mime);
      expect(getLogo.headers['x-content-type-options']).toBe('nosniff');
      expect(getLogo.headers['content-disposition']).toBe('inline');
      expect(getLogo.headers['cache-control']).toBe('private, no-store');
      expect(Buffer.compare(getLogo.body as Buffer, sample.bytes)).toBe(0);

      const upPhoto = await dahira.secretary.agent
        .put(`/api/v1/members/${dahira.member1.memberId}/photo`)
        .set('Content-Type', sample.mime)
        .send(sample.bytes);
      expect(upPhoto.status).toBe(200);
      expect(upPhoto.headers['cache-control']).toBe('no-store');
      expect(upPhoto.body).toMatchObject({
        memberId: dahira.member1.memberId,
        hasPhoto: true,
        photoMimeType: sample.mime,
      });

      const getPhoto = await dahira.member1.agent.get(`/api/v1/members/${dahira.member1.memberId}/photo`);
      expect(getPhoto.status).toBe(200);
      expect(getPhoto.headers['content-type']).toContain(sample.mime);
      expect(getPhoto.headers['x-content-type-options']).toBe('nosniff');
      expect(getPhoto.headers['content-disposition']).toBe('inline');
      expect(getPhoto.headers['cache-control']).toBe('private, no-store');
      expect(Buffer.compare(getPhoto.body as Buffer, sample.bytes)).toBe(0);
    }

    // RM-04 & RM-06 on member photos
    const validPng = makePng(128);
    for (const agent of [dahira.treasurer.agent, dahira.member1.agent]) {
      expect((await agent.put(`/api/v1/members/${dahira.member1.memberId}/photo`).set('Content-Type', 'image/png').send(validPng)).status).toBe(403);
      expect((await agent.delete(`/api/v1/members/${dahira.member1.memberId}/photo`)).status).toBe(403);
    }
    // Secretary cannot modify Dieuwrigne's photo (RM-06), Dieuwrigne can
    expect((await dahira.secretary.agent.put(`/api/v1/members/${dahira.chef.memberId}/photo`).set('Content-Type', 'image/png').send(validPng)).status).toBe(403);
    expect((await dahira.chef.agent.put(`/api/v1/members/${dahira.chef.memberId}/photo`).set('Content-Type', 'image/png').send(validPng)).status).toBe(200);

    // Flags reflected in /auth/me, /members, and /members/:id/card without altering qrPayload
    const meRes = await dahira.member1.agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.dahira.hasLogo).toBe(true);
    expect(meRes.body.dahira.logoUpdatedAt).toBeTruthy();

    const membersRes = await dahira.secretary.agent.get('/api/v1/members');
    expect(membersRes.status).toBe(200);
    const m1Row = membersRes.body.members.find((m: { id: string }) => m.id === dahira.member1.memberId);
    expect(m1Row.hasPhoto).toBe(true);
    expect(m1Row.photoUpdatedAt).toBeTruthy();
    expect(m1Row.photoBytes).toBeUndefined();

    const cardRes = await dahira.member1.agent.get('/api/v1/members/me/card');
    expect(cardRes.status).toBe(200);
    expect(cardRes.body.card).toMatchObject({
      memberId: dahira.member1.memberId,
      hasPhoto: true,
      dahiraHasLogo: true,
    });
    expect(cardRes.body.card.photoUpdatedAt).toBeTruthy();
    expect(cardRes.body.card.dahiraLogoUpdatedAt).toBeTruthy();
    const parsedQr = JSON.parse(cardRes.body.card.qrPayload) as Record<string, unknown>;
    expect(Object.keys(parsedQr).sort()).toEqual(['dahira', 'fullName', 'joinedAt', 'memberNumber', 'v']);

    // Delete logo & photo -> flags false and subsequent GET returns 404
    const delLogo = await dahira.chef.agent.delete('/api/v1/dahira/logo');
    expect(delLogo.status).toBe(200);
    expect(delLogo.headers['cache-control']).toBe('no-store');
    expect(delLogo.body).toEqual({ hasLogo: false, logoUpdatedAt: null });
    expect((await dahira.member1.agent.get('/api/v1/dahira/logo')).status).toBe(404);

    const delPhoto = await dahira.secretary.agent.delete(`/api/v1/members/${dahira.member1.memberId}/photo`);
    expect(delPhoto.status).toBe(200);
    expect(delPhoto.headers['cache-control']).toBe('no-store');
    expect(delPhoto.body).toEqual({ memberId: dahira.member1.memberId, hasPhoto: false, photoUpdatedAt: null });
    expect((await dahira.member1.agent.get(`/api/v1/members/${dahira.member1.memberId}/photo`)).status).toBe(404);

    const meAfter = await dahira.member1.agent.get('/api/v1/auth/me');
    expect(meAfter.body.dahira).toMatchObject({ hasLogo: false, logoUpdatedAt: null });
  });
});

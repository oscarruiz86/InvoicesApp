import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const subject = 'offline-shell-e2e-driver';
const thirdPartyId = '111111111111111111111111';
const assignmentId = '222222222222222222222222';

function signedCredential() {
  const keyMaterial = JSON.parse(readFileSync(new URL('../../test-results/offline-shell-e2e-key.json', import.meta.url), 'utf8')) as { jwks: string; privateKeyPem: string };
  const privateKey = keyMaterial.privateKeyPem;
  const issuedAt = Math.floor(Date.now() / 1000), expiresAt = issuedAt + 3 * 60 * 60;
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({ alg: 'ES256', typ: 'JWT', kid: 'offline-shell-e2e-v1' });
  const payload = encode({ iss: 'invoice-app', aud: 'invoice-offline-capture', sub: subject, thirdPartyId, assignmentIds: [assignmentId],
    scope: 'invoice:offline-capture', iat: issuedAt, exp: expiresAt, jti: 'offline-shell-e2e-ticket' });
  const signingInput = `${header}.${payload}`;
  const signature = sign('sha256', Buffer.from(signingInput), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  const jwk = (JSON.parse(keyMaterial.jwks) as { keys?: Array<Record<string, string>> }).keys?.[0];
  if (!jwk || !verify('sha256', Buffer.from(signingInput), { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')))
    throw new Error('The temporary offline signing key does not match the public JWKS');
  const derivedJwk = createPublicKey(createPrivateKey(privateKey)).export({ format: 'jwk' });
  if (derivedJwk.x !== jwk.x || derivedJwk.y !== jwk.y) throw new Error('The temporary offline signing key pair does not match');
  return { credential: `${signingInput}.${signature}`, expiresAt: new Date(expiresAt * 1000).toISOString(), jwks: keyMaterial.jwks };
}

test('saves offline invoice details and image across reload before returning online', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await page.goto('/tests/e2e/offline-shell-harness.html');
  const ticket = signedCredential();
  await page.evaluate(async value => window.offlineShellE2e.seedCredential(value.credential, value.expiresAt, value.jwks), ticket);
  const validCredential = await page.evaluate(() => window.offlineShellE2e.hasValidCredential());
  expect(validCredential).toBe(true);
  await page.goto('/');
  await page.waitForFunction(() => document.querySelector('#root')?.childElementCount);
  await context.setOffline(true);
  await expect(page.getByRole('heading', { name: 'Captura offline de facturas' })).toBeVisible();

  const manualInvoiceNumber = 'OFFLINE-MANUAL-1';
  const manualImage = { name: 'invoice.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/XGQAAAAASUVORK5CYII=', 'base64') };
  await page.getByRole('combobox', { name: 'Vehículo y asignación' }).click();
  await page.getByRole('option', { name: /ABC123/ }).click();
  await page.getByLabel('Fecha de factura').fill('2026-11-29');
  await page.getByLabel('Hora de factura').fill('10:30');
  await page.getByLabel('Número de factura').fill(manualInvoiceNumber);
  await page.getByLabel('NIT del emisor').fill('900111222');
  await page.getByLabel('Documento del adquiriente').fill('900333444');
  await page.getByLabel('Valor antes de impuestos').fill('100');
  await page.getByLabel('IVA').fill('19');
  await page.getByLabel('Otros impuestos').fill('0');
  await page.getByLabel('Total').fill('119');
  await page.getByRole('button', { name: 'Adjuntar imagen de factura' }).locator('input').setInputFiles(manualImage);
  await page.getByRole('button', { name: 'Guardar en este dispositivo' }).click();
  await page.getByRole('tab', { name: 'Pendientes (1)' }).click();
  await expect(page.getByRole('cell', { name: `Factura ${manualInvoiceNumber}` })).toBeVisible();
  await page.getByRole('button', { name: 'Ver datos' }).first().click();
  const detail = page.getByRole('dialog', { name: 'Datos de la captura offline' });
  await expect(detail.getByLabel('Número de factura')).toHaveValue(manualInvoiceNumber);
  await detail.getByRole('button', { name: 'Ver imagen adjunta' }).click();
  const viewer = page.getByRole('dialog', { name: 'Imagen de la captura offline' });
  await expect(viewer.getByRole('img', { name: 'Imagen adjunta a la factura offline' })).toBeVisible();
  await viewer.getByRole('button', { name: 'Cerrar' }).click();
  await detail.getByRole('button', { name: 'Cerrar' }).click();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Captura offline de facturas' })).toBeVisible();
  await page.getByRole('tab', { name: /Pendientes \(1\)/ }).click();
  await expect(page.getByRole('cell', { name: `Factura ${manualInvoiceNumber}` })).toBeVisible();
  await page.getByRole('button', { name: 'Ver datos' }).first().click();
  const reopenedDetail = page.getByRole('dialog', { name: 'Datos de la captura offline' });
  await expect(reopenedDetail.getByLabel('Número de factura')).toHaveValue(manualInvoiceNumber);
  await reopenedDetail.getByRole('button', { name: 'Ver imagen adjunta' }).click();
  await expect(page.getByRole('dialog', { name: 'Imagen de la captura offline' })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar' }).last().click();
  await reopenedDetail.getByRole('button', { name: 'Cerrar' }).click();
  const onlineReload = page.waitForEvent('load');
  await context.setOffline(false);
  await onlineReload;
  await expect(page.getByRole('heading', { name: 'Captura offline de facturas' })).toBeHidden();
});

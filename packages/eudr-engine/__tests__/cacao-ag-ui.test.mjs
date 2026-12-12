import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PRESET_LOTS, verifyEudrLot } from '../../../public/cacao-ag/app.js';

test('AUCTUM.cacao/ag standalone PWA assets exist and are valid', () => {
  const dir = path.resolve('G:/auctum-platform/public/cacao-ag');
  for (const file of ['index.html', 'app.js', 'manifest.json', 'sw.js']) {
    assert.ok(fs.existsSync(path.join(dir, file)), `Missing ${file}`);
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.short_name, 'AUCTUM.cacao');
});

test('AUCTUM.cacao/ag verifies compliant Côte dIvoire cacao estate & mints <5KB Spaces Proof Card', async () => {
  const res = await verifyEudrLot(PRESET_LOTS.ci_cacao_estate);
  assert.equal(res.compliant, true);
  assert.equal(res.traces_nt_dds.hs_code, '1801');
  assert.equal(res.traces_nt_dds.geometry_type, 'Polygon');
  assert.equal(res.traces_nt_dds.income_floor_met, true);
  assert.equal(res.spaces_proof_card.pii_scrubbed, true);
  assert.ok(res.spaces_proof_card.byte_size < 5120);
  assert.equal(res.attestation_sha256.length, 64);
});

test('AUCTUM.cacao/ag rejects post-2020 deforestation lot fail-closed', async () => {
  const res = await verifyEudrLot(PRESET_LOTS.deforested_reject);
  assert.equal(res.compliant, false);
  assert.ok(res.traces_nt_dds.rejection_reasons.includes('POST_2020_DEFORESTATION_DETECTED'));
  assert.equal(res.spaces_proof_card.status, 'EUDR_REJECTED');
});

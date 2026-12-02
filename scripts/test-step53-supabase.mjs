import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { URL } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const confirmation = 'I_CONFIRM_THIS_IS_A_DISPOSABLE_NON_PRODUCTION_PROJECT';
const must = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`BLOCKED: set ${name} for the disposable staging-only RLS test.`);
  return value;
};

if (process.env.STEP53_ENVIRONMENT !== 'staging' || process.env.STEP53_NON_PROD_CONFIRM !== confirmation) {
  console.error('BLOCKED: this harness requires STEP53_ENVIRONMENT=staging and the exact non-production confirmation token. No request was sent.');
  process.exit(2);
}

const url = new URL(must('STEP53_SUPABASE_URL'));
if (!/^https?:$/.test(url.protocol) || /prod(uction)?/i.test(url.hostname)) {
  throw new Error('BLOCKED: the configured endpoint is invalid or appears production-like. No request was sent.');
}
const anonKey = must('STEP53_SUPABASE_ANON_KEY');
const token = {
  customer: must('STEP53_CUSTOMER_JWT'),
  worker: must('STEP53_WORKER_JWT'),
  admin: must('STEP53_ADMIN_JWT'),
};
const fixture = {
  customerAddressJob: must('STEP53_CUSTOMER_ADDRESS_JOB_ID'),
  customerBId: must('STEP53_CUSTOMER_B_ID'),
  customerBJob: must('STEP53_CUSTOMER_B_JOB_ID'),
  workerVisibleJob: must('STEP53_WORKER_VISIBLE_JOB_ID'),
  adminProfileId: must('STEP53_ADMIN_PROFILE_ID'),
};
const subject = (jwt) => {
  const part = jwt.split('.')[1];
  if (!part) throw new Error('An authenticated JWT is malformed.');
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')).sub;
};
const ids = { customer: subject(token.customer), worker: subject(token.worker), admin: subject(token.admin) };
assert.equal(ids.admin, fixture.adminProfileId, 'Admin fixture id must match the authenticated admin JWT.');
assert.notEqual(ids.customer, fixture.customerBId, 'Customer B fixture must be a different customer.');

const clientFor = (jwt) => createClient(url.toString(), anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
  global: { headers: { Authorization: `Bearer ${jwt}` } },
});
const clients = {
  customer: clientFor(token.customer),
  worker: clientFor(token.worker),
  admin: clientFor(token.admin),
};
const photoIds = [];
const photoPaths = [];
const documentIds = [];
const forgedDocumentPaths = [];
const createdJobIds = new Set();

async function roleCheck(role) {
  const { data, error } = await clients[role].from('profiles').select('id,role').eq('id', ids[role]).single();
  assert.ifError(error);
  assert.equal(data.id, ids[role]);
  assert.equal(data.role, role);
}

async function tryUpdate(client, id, values) {
  const response = await client.from('customer_photos').update(values).eq('id', id).select('id');
  return Boolean(response.error) || (Array.isArray(response.data) && response.data.length === 0);
}

async function cleanup() {
  for (const id of createdJobIds) await clients.customer.rpc('cancel_job', { p_job_id: id });
  for (const path of photoPaths) {
    await clients.admin.storage.from('customer-photos').remove([path]);
  }
  for (const id of photoIds) {
    await clients.admin.from('customer_photos').delete().eq('id', id);
  }
  for (const id of documentIds) {
    await clients.admin.from('worker_documents').update({ status: 'pending', reviewed_by: null, reviewed_at: null, rejection_reason: null }).eq('id', id);
    await clients.worker.from('worker_documents').delete().eq('id', id);
  }
  for (const path of forgedDocumentPaths) {
    const { data } = await clients.worker.from('worker_documents').select('id').eq('storage_path', path).maybeSingle();
    if (data?.id) {
      await clients.admin.from('worker_documents').update({ status: 'pending', reviewed_by: null, reviewed_at: null, rejection_reason: null }).eq('id', data.id);
      await clients.worker.from('worker_documents').delete().eq('id', data.id);
    }
  }
}

try {
  await Promise.all(Object.keys(clients).map(roleCheck));

  // Verify authorization on the private address boundary using ordinary user JWTs, never a privileged key.
  const [customerAddress, adminAddress, workerAddress] = await Promise.all([
    clients.customer.from('job_private_addresses').select('exact_address').eq('job_id', fixture.customerAddressJob),
    clients.admin.from('job_private_addresses').select('exact_address').eq('job_id', fixture.customerAddressJob),
    clients.worker.from('job_private_addresses').select('exact_address').eq('job_id', fixture.customerAddressJob),
  ]);
  assert.ifError(customerAddress.error);
  assert.ifError(adminAddress.error);
  assert.ifError(workerAddress.error);
  assert.equal(customerAddress.data?.length, 1, 'Owning customer must be able to read the migrated private address fixture.');
  assert.equal(adminAddress.data?.length, 1, 'Admin must be able to read the migrated private address fixture.');
  assert.ok(customerAddress.data[0].exact_address, 'Private address fixture must contain a synthetic address.');
  assert.deepEqual(workerAddress.data, [], 'Worker must not read another customer private address.');

  const { data: workerJob, error: workerJobError } = await clients.worker
    .from('jobs').select('id,locality,exact_address').eq('id', fixture.workerVisibleJob).maybeSingle();
  assert.ifError(workerJobError);
  assert.ok(workerJob, 'Worker-visible synthetic job fixture must be readable by the worker.');
  assert.equal(workerJob.exact_address, null, 'Worker-facing jobs API must not return an exact address.');
  assert.ok(workerJob.locality?.trim(), 'Worker-facing job must retain a non-empty approved locality label.');

  // Owner insert is allowed only with pending/null review metadata; owner update is never a review path.
  const forgedPath = `${ids.worker}/step53-forged-${randomUUID()}.pdf`;
  forgedDocumentPaths.push(forgedPath);
  const forgedInsert = await clients.worker.from('worker_documents').insert({
    worker_id: ids.worker,
    document_type: 'government_id',
    storage_path: forgedPath,
    status: 'approved',
    reviewed_by: ids.admin,
    reviewed_at: new Date().toISOString(),
    rejection_reason: 'forged test value',
  }).select('id').maybeSingle();
  assert.ok(forgedInsert.error || !forgedInsert.data, 'Forged review metadata on owner INSERT must be rejected.');
  const forgedRead = await clients.worker.from('worker_documents').select('id').eq('storage_path', forgedPath).maybeSingle();
  assert.ifError(forgedRead.error);
  assert.equal(forgedRead.data, null, 'A forged worker document must not persist.');

  const documentPath = `${ids.worker}/step53-valid-${randomUUID()}.pdf`;
  const pendingDocument = await clients.worker.from('worker_documents').insert({
    worker_id: ids.worker,
    document_type: 'government_id',
    storage_path: documentPath,
    status: 'pending',
    created_at: '2000-01-01T00:00:00.000Z',
  }).select('id,status,reviewed_by,reviewed_at,rejection_reason,created_at').single();
  assert.ifError(pendingDocument.error);
  documentIds.push(pendingDocument.data.id);
  assert.equal(pendingDocument.data.status, 'pending');
  assert.equal(pendingDocument.data.reviewed_by, null);
  assert.notEqual(Date.parse(pendingDocument.data.created_at), Date.parse('2000-01-01T00:00:00.000Z'), 'Owner-supplied document creation time must be replaced by the server.');
  const forgedUpdate = await clients.worker.from('worker_documents').update({
    status: 'approved', reviewed_by: ids.admin,
    reviewed_at: new Date().toISOString(), rejection_reason: 'forged update',
  }).eq('id', pendingDocument.data.id).select('id');
  assert.ok(forgedUpdate.error || forgedUpdate.data?.length === 0, 'Worker review-field UPDATE must be rejected.');
  const forgedCreatedAtUpdate = await clients.worker.from('worker_documents')
    .update({ created_at: '1999-01-01T00:00:00.000Z' }).eq('id', pendingDocument.data.id).select('id');
  assert.ok(forgedCreatedAtUpdate.error || forgedCreatedAtUpdate.data?.length === 0, 'Worker must not rewrite the document creation timestamp.');
  const unchangedDocument = await clients.worker.from('worker_documents')
    .select('status,reviewed_by,reviewed_at,rejection_reason,created_at').eq('id', pendingDocument.data.id).single();
  assert.ifError(unchangedDocument.error);
  assert.equal(unchangedDocument.data.status, 'pending');
  assert.equal(unchangedDocument.data.reviewed_by, null);
  assert.equal(unchangedDocument.data.reviewed_at, null);
  assert.equal(unchangedDocument.data.rejection_reason, null);
  assert.equal(Date.parse(unchangedDocument.data.created_at), Date.parse(pendingDocument.data.created_at), 'Owner update must preserve the server-set document creation time.');

  // Exercise the real owner-prefixed Storage upload + metadata insert + deletion policies.
  const photoPath = `${ids.customer}/${randomUUID()}.png`;
  photoPaths.push(photoPath);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN1sAAAAASUVORK5CYII=', 'base64');
  const upload = await clients.customer.storage.from('customer-photos').upload(photoPath, png, { upsert: false, contentType: 'image/png' });
  assert.ifError(upload.error);
  const insertedPhoto = await clients.customer.from('customer_photos').insert({
    customer_id: ids.customer, storage_path: photoPath, mime_type: 'image/png', byte_size: png.length,
  }).select('id,customer_id,job_id,storage_path,expires_at,retention_hold').single();
  assert.ifError(insertedPhoto.error);
  const photo = insertedPhoto.data;
  photoIds.push(photo.id);
  assert.equal(photo.job_id, null);
  assert.equal(photo.retention_hold, false);

  const wrongFolderPath = `${ids.customerBId}/${randomUUID()}.png`;
  const wrongFolderInsert = await clients.customer.from('customer_photos').insert({
    customer_id: ids.customer, storage_path: wrongFolderPath, mime_type: 'image/png', byte_size: png.length,
  }).select('id').maybeSingle();
  if (wrongFolderInsert.data?.id) photoIds.push(wrongFolderInsert.data.id);
  assert.ok(wrongFolderInsert.error || !wrongFolderInsert.data, 'Owner must not bind metadata to another customer storage folder.');

  const forgedLifecyclePath = `${ids.customer}/step53-lifecycle-${randomUUID()}.png`;
  const forgedLifecycle = await clients.customer.from('customer_photos').insert({
    customer_id: ids.customer,
    storage_path: forgedLifecyclePath,
    mime_type: 'image/png',
    byte_size: png.length,
    expires_at: '2099-01-01T00:00:00.000Z',
    retention_hold: true,
    cleanup_attempts: 20,
    cleanup_claimed_at: '2099-01-01T00:00:00.000Z',
  }).select('id').maybeSingle();
  if (forgedLifecycle.data?.id) photoIds.push(forgedLifecycle.data.id);
  assert.ok(forgedLifecycle.error || !forgedLifecycle.data, 'Owner must not forge expiration, retention, or cleanup-claim metadata.');

  const updateAttempts = [
    { customer_id: fixture.customerBId },
    { job_id: fixture.customerBJob },
    { storage_path: wrongFolderPath },
    { expires_at: '2099-01-01T00:00:00.000Z' },
    { retention_hold: true },
  ];
  for (const values of updateAttempts) {
    assert.equal(await tryUpdate(clients.customer, photo.id, values), true, `Owner update must be blocked for ${Object.keys(values)[0]}.`);
  }
  const unchangedPhoto = await clients.customer.from('customer_photos')
    .select('customer_id,job_id,storage_path,expires_at,retention_hold').eq('id', photo.id).single();
  assert.ifError(unchangedPhoto.error);
  assert.equal(unchangedPhoto.data.customer_id, ids.customer);
  assert.equal(unchangedPhoto.data.job_id, null);
  assert.equal(unchangedPhoto.data.storage_path, photoPath);
  assert.equal(unchangedPhoto.data.expires_at, photo.expires_at);
  assert.equal(unchangedPhoto.data.retention_hold, false);

  const adminUpdate = await clients.admin.from('customer_photos').update({ retention_hold: true })
    .eq('id', photo.id).select('id').single();
  assert.ifError(adminUpdate.error);
  const adminRestore = await clients.admin.from('customer_photos').update({ retention_hold: false })
    .eq('id', photo.id).select('id').single();
  assert.ifError(adminRestore.error);

  if (process.env.STEP53_RUN_MUTATING_RPC_TESTS === '1') {
    const requestId = randomUUID();
    const args = {
      p_request_id: requestId,
      p_trade: 'Plumbing',
      p_issue: 'Synthetic Step 5.3 staging retry test',
      p_urgency: 'Normal',
      p_language: 'EN',
      p_safety_flag: false,
      p_safety_reasons: [],
      p_locality: 'Synthetic staging locality',
      p_photo_paths: [photoPath],
      p_latitude: 0,
      p_longitude: 0,
    };
    const concurrent = await Promise.all([
      clients.customer.rpc('create_customer_job_with_photos', args),
      clients.customer.rpc('create_customer_job_with_photos', args),
    ]);
    const idsFromCalls = concurrent.map(({ data }) => (Array.isArray(data) ? data[0] : data)?.id).filter(Boolean);
    idsFromCalls.forEach((id) => createdJobIds.add(id));
    concurrent.forEach(({ error }) => assert.ifError(error));
    assert.equal(idsFromCalls.length, 2, 'Both concurrent first-use calls must return a job.');
    assert.equal(idsFromCalls[0], idsFromCalls[1], 'Concurrent identical request ids must resolve to one job.');
    const createdJobId = idsFromCalls[0];

    const photoBeforeReplay = await clients.customer.from('customer_photos')
      .select('job_id,expires_at').eq('id', photo.id).single();
    assert.ifError(photoBeforeReplay.error);
    assert.equal(photoBeforeReplay.data.job_id, createdJobId);
    const repeated = await clients.customer.rpc('create_customer_job_with_photos', args);
    assert.ifError(repeated.error);
    assert.equal((Array.isArray(repeated.data) ? repeated.data[0] : repeated.data)?.id, createdJobId);
    const photoAfterReplay = await clients.customer.from('customer_photos')
      .select('job_id,expires_at').eq('id', photo.id).single();
    assert.ifError(photoAfterReplay.error);
    assert.equal(photoAfterReplay.data.expires_at, photoBeforeReplay.data.expires_at, 'Retry must not extend photo retention.');

    const changedCoordinates = await clients.customer.rpc('create_customer_job_with_photos', { ...args, p_longitude: 0.01 });
    assert.ok(changedCoordinates.error, 'A request-id replay with changed coordinates must fail.');
    const changedPayload = await clients.customer.rpc('create_customer_job_with_photos', { ...args, p_trade: 'Electrical' });
    assert.ok(changedPayload.error, 'A request-id replay with a changed job payload must fail.');
    const changedPhotos = await clients.customer.rpc('create_customer_job_with_photos', { ...args, p_photo_paths: [] });
    assert.ok(changedPhotos.error, 'A request-id replay with a changed photo set must fail.');

    const racePhotoPath = `${ids.customer}/${randomUUID()}.png`;
    photoPaths.push(racePhotoPath);
    const raceUpload = await clients.customer.storage.from('customer-photos').upload(racePhotoPath, png, { upsert: false, contentType: 'image/png' });
    assert.ifError(raceUpload.error);
    const racePhoto = await clients.customer.from('customer_photos').insert({
      customer_id: ids.customer, storage_path: racePhotoPath, mime_type: 'image/png', byte_size: png.length,
    }).select('id').single();
    assert.ifError(racePhoto.error);
    photoIds.push(racePhoto.data.id);
    const raceArgs = { ...args, p_photo_paths: [racePhotoPath] };
    const competing = await Promise.all([
      clients.customer.rpc('create_customer_job_with_photos', { ...raceArgs, p_request_id: randomUUID() }),
      clients.customer.rpc('create_customer_job_with_photos', { ...raceArgs, p_request_id: randomUUID() }),
    ]);
    const winners = competing.filter(({ error }) => !error);
    const losers = competing.filter(({ error }) => error);
    assert.equal(winners.length, 1, 'Exactly one competing request may associate a single photo.');
    assert.equal(losers.length, 1, 'The losing request must fail instead of succeeding without its requested photo.');
    const winningJob = Array.isArray(winners[0].data) ? winners[0].data[0] : winners[0].data;
    assert.ok(winningJob?.id, 'The winning photo association must return its job.');
    createdJobIds.add(winningJob.id);
    const racePhotoState = await clients.customer.from('customer_photos').select('job_id').eq('id', racePhoto.data.id).single();
    assert.ifError(racePhotoState.error);
    assert.equal(racePhotoState.data.job_id, winningJob.id, 'The photo must be associated with the only successful job.');
    console.log('PASS: gated concurrent first insert, immutable retry job/location/photo payload, no expiry refresh, and single-winner photo association.');
  }

  const ownerMetadataDelete = await clients.customer.from('customer_photos').delete().eq('id', photo.id).select('id');
  assert.ok(ownerMetadataDelete.error || ownerMetadataDelete.data?.length === 0, 'Owners must not delete metadata while leaving a Storage object behind.');
  const stillPresentPhoto = await clients.customer.from('customer_photos').select('id').eq('id', photo.id).single();
  assert.ifError(stillPresentPhoto.error);
  assert.equal(stillPresentPhoto.data.id, photo.id, 'Blocked owner deletion must preserve photo metadata.');

  const photoBeforeRemoval = await clients.customer.from('customer_photos').select('job_id').eq('id', photo.id).single();
  assert.ifError(photoBeforeRemoval.error);
  let objectDelete;
  if (photoBeforeRemoval.data.job_id) {
    const ownerStorageDelete = await clients.customer.storage.from('customer-photos').remove([photoPath]);
    assert.ok(ownerStorageDelete.error || ownerStorageDelete.data?.length === 0, 'Owners must not remove Storage objects already associated with a job.');
    objectDelete = await clients.admin.storage.from('customer-photos').remove([photoPath]);
  } else {
    objectDelete = await clients.customer.storage.from('customer-photos').remove([photoPath]);
  }
  assert.ifError(objectDelete.error);
  const metadataDelete = await clients.admin.from('customer_photos').delete().eq('id', photo.id).select('id').single();
  assert.ifError(metadataDelete.error);
  photoIds.splice(photoIds.indexOf(photo.id), 1);
  photoPaths.splice(photoPaths.indexOf(photoPath), 1);

  console.log('PASS: authenticated private-address isolation, worker document review controls, and customer photo owner/admin policies.');
  console.log('Evidence is staging-only; no privileged database key was used.');
} finally {
  await cleanup();
}

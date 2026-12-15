import { Router } from 'express';
import { pool, query } from './db.js';
import { allocateId } from './ids.js';

const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
const enumValues = {
  bloodGroup: bloodGroups,
  component: ['Whole Blood', 'Plasma', 'Platelets'],
  gender: ['Male', 'Female', 'Other'],
  priority: ['High', 'Low'],
  status: ['Pending', 'Done', 'Scheduled', 'Completed', 'Cancelled'],
  purpose: ['Blood Donation', 'Platelet Donation', 'Plasma Donation', 'Health Checkup'],
};
const resources = {
  donors: { table: 'donor', idColumn: 'donor_id', sequence: true, fields: { name: 'name', age: 'age', bloodGroup: 'blood_group', phone: 'phone', city: 'city', email: 'email' }, maxLength: { name: 100, phone: 15, city: 50, email: 100 }, required: ['name','age','bloodGroup','phone','city'], numbers: ['age'], references: {} },
  banks: { table: 'blood_bank', idColumn: 'bank_id', fields: { name: 'bank_name', city: 'city' }, maxLength: { name: 100, city: 50 }, required: ['name','city'], references: {} },
  hospitals: { table: 'hospital', idColumn: 'hospital_id', sequence: true, fields: { name: 'Address', city: 'city' }, maxLength: { city: 30 }, required: ['name','city'], references: {} },
  stock: { table: 'blood_stock', idColumn: 'stock_id', fields: { bloodGroup: 'blood_group', component: 'component_type', units: 'units_available', bankId: 'bank_id', collected: 'collection_date', expiry: 'expiry_date' }, required: ['bloodGroup','component','units','bankId'], numbers: ['units','bankId'], dates: ['collected','expiry'], references: { bankId: 'blood_bank' } },
  recipients: { table: 'recipient', idColumn: 'recipient_id', sequence: true, fields: { name: 'name', age: 'age', bloodGroup: 'blood_group', phone: 'phone', city: 'city', gender: 'gender', hospitalId: 'hospital_id' }, maxLength: { name: 100, phone: 15, city: 50, gender: 20 }, required: ['name','age','bloodGroup','phone','city','gender','hospitalId'], numbers: ['age','hospitalId'], references: { hospitalId: 'hospital' } },
  requests: { table: 'blood_request', idColumn: 'request_id', fields: { recipientId: 'recipient_id', hospitalId: 'hospital_id', bloodGroup: 'blood_group', date: 'request_date', priority: 'priority', status: 'request_status' }, required: ['recipientId','hospitalId','bloodGroup','date','priority','status'], numbers: ['recipientId','hospitalId'], dates: ['date'], references: { recipientId: 'recipient', hospitalId: 'hospital' } },
  donations: { table: 'blood_donation', idColumn: 'donation_id', fields: { donorId: 'donor_id', bankId: 'bank_id', date: 'donation_date', bloodGroup: 'blood_group', quantity: 'quantity', hemoglobin: 'hemoglobin_level', status: 'donation_status' }, required: ['donorId','bankId','date','bloodGroup','quantity','hemoglobin','status'], numbers: ['donorId','bankId','quantity'], dates: ['date'], references: { donorId: 'donor', bankId: 'blood_bank' } },
  appointments: { table: 'appointment', idColumn: 'appointment_id', fields: { donorId: 'donor_id', bankId: 'bank_id', date: 'appointment_date', time: 'appointment_time', purpose: 'purpose', status: 'appointment_status' }, required: ['donorId','bankId','date','time','purpose','status'], numbers: ['donorId','bankId'], dates: ['date'], times: ['time'], references: { donorId: 'donor', bankId: 'blood_bank' } },
};
const fieldsSql = (resource) => Object.entries(resource.fields).map(([field, column]) => `\`${column}\` AS \`${field}\``).join(', ');

async function validateReferences(resource, organizationId, values) {
  for (const [field, table] of Object.entries(resource.references || {})) {
    if (values[field] === undefined) continue;
    const rows = await query(`SELECT id FROM \`${table}\` WHERE id = ? AND organization_id = ? LIMIT 1`, [values[field], organizationId]);
    if (!rows.length) return `${field} is not available in this workspace.`;
  }
  return null;
}

function parseValues(resource, body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Request body must be a JSON object.' };
  const allowed = new Set(Object.keys(resource.fields));
  if (Object.keys(body).some((key) => !allowed.has(key))) return { error: 'Request contains an unsupported field.' };
  const values = {};
  for (const field of Object.keys(resource.fields)) {
    if (!(field in body)) {
      if (!partial && resource.required.includes(field)) return { error: `${field} is required.` };
      continue;
    }
    let value = body[field];
    if (value === '' && ['email','collected','expiry'].includes(field)) value = null;
    if (value === null && !resource.required.includes(field)) { values[field] = null; continue; }
    if (resource.numbers?.includes(field)) {
      value = Number(value);
      if (!Number.isSafeInteger(value) || value < 0) return { error: `${field} must be a non-negative whole number.` };
      if (field === 'age' && (value > 120 || (resource.table === 'donors' && value < 18))) return { error: resource.table === 'donors' ? 'Donors must be between 18 and 120 years old.' : 'Age must be 120 or less.' };
      if (field === 'quantity' && (value < 1 || value >= 350)) return { error: 'Donation quantity must be between 1 and 349 ml.' };
      if (field === 'units' && value > 65535) return { error: 'Units must be 65,535 or less.' };
    } else if (field === 'hemoglobin') {
      value = Number(value);
      if (!Number.isSafeInteger(value) || value < 1 || value > 30) return { error: 'Hemoglobin must be a whole number between 1 and 30.' };
    } else if (resource.dates?.includes(field)) {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return { error: `${field} must use YYYY-MM-DD format.` };
      const [year, month, day] = value.split('-').map(Number);
      const parsedDate = new Date(Date.UTC(year, month - 1, day));
      if (parsedDate.getUTCFullYear() !== year || parsedDate.getUTCMonth() !== month - 1 || parsedDate.getUTCDate() !== day) return { error: `${field} must be a real calendar date.` };
    } else if (resource.times?.includes(field)) {
      if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value) || Number(value.slice(0, 2)) > 23 || Number(value.slice(3, 5)) > 59) return { error: 'Time must be a valid 24-hour time (HH:MM).' };
    } else if (enumValues[field]) {
      const allowed = field === 'status' && resource.table === 'appointments' ? ['Scheduled','Completed','Cancelled'] : field === 'status' ? ['Pending','Done'] : enumValues[field];
      if (!allowed.includes(value)) return { error: `${field} has an unsupported value.` };
    } else if (typeof value === 'string') {
      value = value.trim();
      const max = resource.maxLength?.[field] || (field === 'email' ? 254 : field === 'phone' ? 24 : 120);
      if (!value && resource.required.includes(field)) return { error: `${field} is required.` };
      if (value.length > max) return { error: `${field} is too long.` };
      if (field === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return { error: 'Email address is invalid.' };
    } else return { error: `${field} has an invalid value.` };
    if (field === 'status' && resource.table === 'blood_donation') value = value.toLowerCase();
    values[field] = value;
  }
  return { values };
}

export const dataRouter = Router();
for (const [endpoint, resource] of Object.entries(resources)) {
  const path = `/${endpoint === 'banks' ? 'blood-banks' : endpoint === 'stock' ? 'blood-stock' : endpoint === 'requests' ? 'blood-requests' : endpoint === 'donations' ? 'blood-donations' : endpoint}`;
  dataRouter.get(path, async (req, res) => {
    const rows = await query(`SELECT \`${resource.idColumn}\` AS id, ${fieldsSql(resource)} FROM \`${resource.table}\` WHERE organization_id = ? ORDER BY \`${resource.idColumn}\` DESC`, [req.user.organizationId]);
    return res.json(rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === 'bigint' ? Number(value) : key === 'time' && typeof value === 'string' ? value.slice(0, 5) : key === 'status' && resource.table === 'blood_donation' && typeof value === 'string' ? value.split(',').map((part) => part[0].toUpperCase() + part.slice(1)).join(',') : value]))));
  });
  dataRouter.post(path, async (req, res) => {
    const parsed = parseValues(resource, req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const referenceError = await validateReferences(resource, req.user.organizationId, parsed.values);
    if (referenceError) return res.status(400).json({ message: referenceError });
    const entries = Object.entries(parsed.values);
    const id = resource.sequence ? await allocateId(resource.table) : null;
    const columns = entries.map(([key]) => `\`${resource.fields[key]}\``);
    const values = entries.map(([, value]) => value);
    if (id !== null) { columns.unshift(`\`${resource.idColumn}\``); values.unshift(id); }
    const result = await query(`INSERT INTO \`${resource.table}\` (organization_id, ${columns.join(', ')}) VALUES (?, ${values.map(() => '?').join(', ')})`, [req.user.organizationId, ...values]);
    return res.status(201).json({ id: id ?? result.insertId, ...parsed.values });
  });
  dataRouter.put(`${path}/:id`, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ message: 'Record id is invalid.' });
    const parsed = parseValues(resource, req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const referenceError = await validateReferences(resource, req.user.organizationId, parsed.values);
    if (referenceError) return res.status(400).json({ message: referenceError });
    const entries = Object.entries(parsed.values);
    const assignments = entries.map(([key]) => `\`${resource.fields[key]}\` = ?`).join(', ');
    const result = await query(`UPDATE \`${resource.table}\` SET ${assignments} WHERE \`${resource.idColumn}\` = ? AND organization_id = ?`, [...entries.map(([, value]) => value), id, req.user.organizationId]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Record not found.' });
    return res.json({ id, ...parsed.values });
  });
  dataRouter.patch(`${path}/:id`, async (req, res, next) => {
    if (endpoint !== 'requests') return next();
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ message: 'Record id is invalid.' });
    const parsed = parseValues({ fields: { status: 'status' }, required: ['status'] }, req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const result = await query('UPDATE blood_request SET request_status = ? WHERE request_id = ? AND organization_id = ?', [parsed.values.status, id, req.user.organizationId]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Request not found.' });
    return res.json({ id, ...parsed.values });
  });
  dataRouter.delete(`${path}/:id`, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ message: 'Record id is invalid.' });
    const result = await query(`DELETE FROM \`${resource.table}\` WHERE \`${resource.idColumn}\` = ? AND organization_id = ?`, [id, req.user.organizationId]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Record not found.' });
    return res.status(204).end();
  });
}

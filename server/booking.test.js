import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { availableSlots, createBooking, listBookings } from './booking.js';
import { createDatabase } from './database.js';

const beforeAppointmentDay = new Date('2026-07-20T12:00:00.000Z');
const appointmentDate = '2026-07-21';

function withDatabase(run) {
  const directory = mkdtempSync(join(tmpdir(), 'morrow-bookings-'));
  const db = createDatabase(join(directory, 'test.sqlite'));
  try {
    run(db);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

test('lists available salon-local slots and excludes closed days', () => {
  withDatabase((db) => {
    assert.equal(availableSlots(db, appointmentDate, 'downtown', 'cut-finish', beforeAppointmentDay).length, 15);
    assert.equal(availableSlots(db, appointmentDate, 'riverside', 'cut-finish', beforeAppointmentDay)[0], '10:00');
    assert.deepEqual(availableSlots(db, '2026-07-26', 'downtown', 'cut-finish', beforeAppointmentDay), []);
    assert.equal(availableSlots(db, '2026-07-21', 'downtown', 'missing-service', beforeAppointmentDay), null);
  });
});

test('creates a booking and removes overlapping slots for every service', () => {
  withDatabase((db) => {
    const booking = createBooking(db, {
      customerName: '  Alex Rivera  ',
      customerEmail: 'ALEX@example.com',
      branchId: 'downtown',
      serviceId: 'cut-finish',
      date: appointmentDate,
      startTime: '10:00',
    }, beforeAppointmentDay);

    assert.equal(booking.booking.customerName, 'Alex Rivera');
    assert.equal(booking.booking.customerEmail, 'alex@example.com');
    assert.equal(booking.booking.branchName, 'Downtown');
    assert.equal(booking.booking.endTime, '11:00');
    assert.equal(availableSlots(db, appointmentDate, 'downtown', 'blowout', beforeAppointmentDay).includes('10:30'), false);
    assert.equal(availableSlots(db, appointmentDate, 'riverside', 'blowout', beforeAppointmentDay).includes('10:00'), true);
    assert.equal(listBookings(db).length, 1);

    const conflict = createBooking(db, {
      customerName: 'Taylor Reed',
      customerEmail: 'taylor@example.com',
      branchId: 'downtown',
      serviceId: 'blowout',
      date: appointmentDate,
      startTime: '10:30',
    }, beforeAppointmentDay);
    assert.equal(conflict.conflict, true);
    assert.equal(listBookings(db).length, 1);
  });
});

test('rejects invalid customer details, out-of-range dates, and past times', () => {
  withDatabase((db) => {
    const base = {
      customerName: 'Jamie Lee',
      customerEmail: 'jamie@example.com',
      branchId: 'downtown',
      serviceId: 'cut-finish',
      date: appointmentDate,
      startTime: '10:00',
    };

    assert.match(createBooking(db, { ...base, customerEmail: 'invalid' }, beforeAppointmentDay).error, /email/i);
    assert.match(createBooking(db, { ...base, date: '2026-02-30' }, beforeAppointmentDay).error, /date/i);
    assert.match(createBooking(db, { ...base, date: appointmentDate }, new Date('2026-07-21T13:00:00.000Z')).error, /no longer available/i);
    assert.equal(listBookings(db).length, 0);
  });
});

test('rejects services that are not offered at the chosen branch', () => {
  withDatabase((db) => {
    const result = createBooking(db, {
      customerName: 'Jamie Lee',
      customerEmail: 'jamie@example.com',
      branchId: 'downtown',
      serviceId: 'scalp-ritual',
      date: appointmentDate,
      startTime: '10:00',
    }, beforeAppointmentDay);

    assert.match(result.error, /valid service for this branch/i);
    assert.equal(listBookings(db).length, 0);
  });
});

test('adds branch details to legacy bookings without changing their existing data', () => {
  const directory = mkdtempSync(join(tmpdir(), 'morrow-legacy-bookings-'));
  const path = join(directory, 'legacy.sqlite');
  const legacyDb = new Database(path);
  legacyDb.exec(`CREATE TABLE bookings (
    id TEXT PRIMARY KEY,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    service_id TEXT NOT NULL,
    service_name TEXT NOT NULL,
    price_cents INTEGER NOT NULL,
    date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`);
  legacyDb.prepare(`INSERT INTO bookings VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    'legacy-id', 'Casey Lane', 'casey@example.com', 'cut-finish', 'Cut & finish', 7500,
    appointmentDate, '10:00', '11:00', '2026-07-20T12:00:00.000Z',
  );
  legacyDb.close();

  const db = createDatabase(path);
  try {
    const [booking] = listBookings(db);
    assert.equal(booking.id, 'legacy-id');
    assert.equal(booking.customerName, 'Casey Lane');
    assert.equal(booking.serviceName, 'Cut & finish');
    assert.equal(booking.branchId, 'downtown');
    assert.equal(booking.branchName, 'Downtown');
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

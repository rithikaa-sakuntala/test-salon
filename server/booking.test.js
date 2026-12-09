import assert from 'node:assert/strict';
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
    assert.equal(availableSlots(db, appointmentDate, 'cut-finish', beforeAppointmentDay).length, 15);
    assert.deepEqual(availableSlots(db, '2026-07-26', 'cut-finish', beforeAppointmentDay), []);
    assert.equal(availableSlots(db, '2026-07-21', 'missing-service', beforeAppointmentDay), null);
  });
});

test('creates a booking and removes overlapping slots for every service', () => {
  withDatabase((db) => {
    const booking = createBooking(db, {
      customerName: '  Alex Rivera  ',
      customerEmail: 'ALEX@example.com',
      serviceId: 'cut-finish',
      date: appointmentDate,
      startTime: '10:00',
    }, beforeAppointmentDay);

    assert.equal(booking.booking.customerName, 'Alex Rivera');
    assert.equal(booking.booking.customerEmail, 'alex@example.com');
    assert.equal(booking.booking.endTime, '11:00');
    assert.equal(availableSlots(db, appointmentDate, 'blowout', beforeAppointmentDay).includes('10:30'), false);
    assert.equal(listBookings(db).length, 1);

    const conflict = createBooking(db, {
      customerName: 'Taylor Reed',
      customerEmail: 'taylor@example.com',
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

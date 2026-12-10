import { randomUUID } from 'node:crypto';
import { salon } from './config.js';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

function isCalendarDate(value) {
  if (typeof value !== 'string' || !datePattern.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function localDateTime(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return { date: `${value.year}-${value.month}-${value.day}`, time: `${value.hour}:${value.minute}` };
}

function minuteOfDay(value) {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

function timeString(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function dateIsBookable(date, now, timeZone) {
  if (!isCalendarDate(date)) return false;
  const today = localDateTime(now, timeZone);
  const maxDate = new Date(`${today.date}T00:00:00.000Z`);
  maxDate.setUTCDate(maxDate.getUTCDate() + 90);
  return date >= today.date && date <= maxDate.toISOString().slice(0, 10);
}

export function availableSlots(db, date, branchId, serviceId, now = new Date()) {
  const branch = salon.branches.find((item) => item.id === branchId);
  const service = branch?.services.find((item) => item.id === serviceId);
  if (!branch || !service || !dateIsBookable(date, now, branch.timeZone)) return null;

  const dayOfWeek = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  if (!branch.schedule.days.includes(dayOfWeek)) return [];

  const open = minuteOfDay(branch.schedule.opensAt);
  const close = minuteOfDay(branch.schedule.closesAt);
  const today = localDateTime(now, branch.timeZone);
  const currentParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: branch.timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const currentTime = `${currentParts.find((part) => part.type === 'hour').value}:${currentParts.find((part) => part.type === 'minute').value}`;
  const booked = db.prepare('SELECT start_time, end_time FROM bookings WHERE branch_id = ? AND date = ?').all(branch.id, date);
  const slots = [];

  for (let start = open; start + service.durationMinutes <= close; start += branch.schedule.intervalMinutes) {
    const end = start + service.durationMinutes;
    const startTime = timeString(start);
    const endTime = timeString(end);
    if (date === today.date && startTime <= currentTime) continue;
    if (booked.some((booking) => booking.start_time < endTime && booking.end_time > startTime)) continue;
    slots.push(startTime);
  }
  return slots;
}

export function createBooking(db, input, now = new Date()) {
  const customerName = typeof input.customerName === 'string' ? input.customerName.trim() : '';
  const customerEmail = typeof input.customerEmail === 'string' ? input.customerEmail.trim().toLowerCase() : '';
  const branch = salon.branches.find((item) => item.id === input.branchId);
  const service = branch?.services.find((item) => item.id === input.serviceId);

  if (!customerName || customerName.length > 100) return { error: 'Enter a name up to 100 characters.' };
  if (customerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) return { error: 'Enter a valid email address.' };
  if (!branch) return { error: 'Choose a valid branch.' };
  if (!service) return { error: 'Choose a valid service for this branch.' };
  if (typeof input.startTime !== 'string' || !timePattern.test(input.startTime)) return { error: 'Choose a valid appointment time.' };

  const start = minuteOfDay(input.startTime);
  const endTime = timeString(start + service.durationMinutes);
  const booking = {
    id: randomUUID(),
    customerName,
    customerEmail,
    branchId: branch.id,
    branchName: branch.name,
    serviceId: service.id,
    serviceName: service.name,
    priceCents: service.priceCents,
    date: input.date,
    startTime: input.startTime,
    endTime,
    createdAt: now.toISOString(),
  };

  return db.transaction(() => {
    const slots = availableSlots(db, input.date, branch.id, service.id, now);
    if (slots === null) return { error: 'Choose a date within the next 90 days.' };
    if (!slots.includes(input.startTime)) return { conflict: true, error: 'That time is no longer available. Please choose another.' };

    db.prepare(`INSERT INTO bookings
      (id, customer_name, customer_email, branch_id, branch_name, service_id, service_name, price_cents, date, start_time, end_time, created_at)
      VALUES (@id, @customerName, @customerEmail, @branchId, @branchName, @serviceId, @serviceName, @priceCents, @date, @startTime, @endTime, @createdAt)`)
      .run(booking);
    return { booking };
  })();
}

export function listBookings(db) {
  return db.prepare(`SELECT id, customer_name AS customerName, customer_email AS customerEmail,
    branch_id AS branchId, branch_name AS branchName,
    service_id AS serviceId, service_name AS serviceName, price_cents AS priceCents,
    date, start_time AS startTime, end_time AS endTime, created_at AS createdAt
    FROM bookings ORDER BY date DESC, start_time DESC`).all();
}

export const salon = {
  name: 'Morrow Salon',
  timeZone: process.env.SALON_TIME_ZONE || 'UTC',
  schedule: {
    days: [2, 3, 4, 5, 6],
    opensAt: '09:00',
    closesAt: '17:00',
    intervalMinutes: 30,
  },
  services: [
    { id: 'cut-finish', name: 'Cut & finish', description: 'A tailored cut and polished finish.', durationMinutes: 60, priceCents: 7500 },
    { id: 'blowout', name: 'Signature blowout', description: 'A fresh, lasting style with a salon finish.', durationMinutes: 45, priceCents: 4500 },
    { id: 'gloss-refresh', name: 'Gloss refresh', description: 'A dimensional gloss and finish.', durationMinutes: 90, priceCents: 11000 },
  ],
};

try {
  new Intl.DateTimeFormat('en', { timeZone: salon.timeZone });
} catch {
  throw new Error(`SALON_TIME_ZONE is not a valid IANA time zone: ${salon.timeZone}`);
}

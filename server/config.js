const timeZone = process.env.SALON_TIME_ZONE || 'UTC';
const schedule = {
  days: [2, 3, 4, 5, 6],
  opensAt: '09:00',
  closesAt: '17:00',
  intervalMinutes: 30,
};

const services = [
  { id: 'cut-finish', name: 'Cut & finish', description: 'A tailored cut and polished finish.', durationMinutes: 60, priceCents: 7500 },
  { id: 'blowout', name: 'Signature blowout', description: 'A fresh, lasting style with a salon finish.', durationMinutes: 45, priceCents: 4500 },
  { id: 'gloss-refresh', name: 'Gloss refresh', description: 'A dimensional gloss and finish.', durationMinutes: 90, priceCents: 11000 },
];

export const salon = {
  name: 'Morrow Salon',
  branches: [
    {
      id: 'downtown',
      name: 'Downtown',
      address: '12 Market Street',
      timeZone,
      schedule,
      services,
    },
    {
      id: 'riverside',
      name: 'Riverside',
      address: '48 River Road',
      timeZone,
      schedule: { ...schedule, opensAt: '10:00', closesAt: '18:00' },
      services: [
        ...services,
        { id: 'scalp-ritual', name: 'Scalp ritual', description: 'A restorative treatment and relaxing finish.', durationMinutes: 60, priceCents: 8500 },
      ],
    },
  ],
};

try {
  for (const branch of salon.branches) new Intl.DateTimeFormat('en', { timeZone: branch.timeZone });
} catch {
  throw new Error(`SALON_TIME_ZONE is not a valid IANA time zone: ${timeZone}`);
}

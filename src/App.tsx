import { FormEvent, useEffect, useState } from 'react';

type Service = {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  priceCents: number;
};

type Booking = {
  id: string;
  customerName: string;
  customerEmail: string;
  branchId: string;
  branchName: string;
  serviceName: string;
  priceCents: number;
  date: string;
  startTime: string;
  endTime: string;
};

type Branch = {
  id: string;
  name: string;
  address: string;
  timeZone: string;
  services: Service[];
};

type SalonConfig = {
  name: string;
  branches: Branch[];
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new Error('We could not reach the salon. Check your connection and try again.');
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Something went wrong. Please try again.');
  return body as T;
}

function localDateString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function displayDate(date: string) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${date}T12:00:00`));
}

function displayTime(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, hour, minute));
}

function price(priceCents: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(priceCents / 100);
}

export default function App() {
  const isAdmin = window.location.pathname.startsWith('/admin');
  const [config, setConfig] = useState<SalonConfig | null>(null);
  const [configError, setConfigError] = useState('');

  useEffect(() => {
    loadConfig();
  }, []);

  function loadConfig() {
    setConfigError('');
    request<SalonConfig>('/api/config')
      .then(setConfig)
      .catch((error: Error) => setConfigError(error.message));
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="wordmark" href="/" aria-label="Morrow Salon home">
          <span className="wordmark-symbol" aria-hidden="true">m</span>
          <span>MORROW <small>SALON</small></span>
        </a>
        <a className="header-link" href={isAdmin ? '/' : '/admin'}>
          {isAdmin ? '← Back to booking' : 'Studio portal'}
        </a>
      </header>
      <main>
        {configError ? (
          <section className="notice error-notice config-error" role="alert">{configError}<button className="text-button" type="button" onClick={loadConfig}>Try again</button></section>
        ) : !config ? (
          <section className="loading-state" role="status">Getting things ready…</section>
        ) : isAdmin ? (
          <AdminView salonName={config.name} />
        ) : (
          <BookingView config={config} />
        )}
      </main>
      <footer className="site-footer">
        <span>Thoughtful care, at your own pace.</span>
        <span>Appointments shown in your selected branch’s local time</span>
      </footer>
    </div>
  );
}

function BookingView({ config }: { config: SalonConfig }) {
  const [branchId, setBranchId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<string[]>([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [availabilityAttempt, setAvailabilityAttempt] = useState(0);
  const [startTime, setStartTime] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmation, setConfirmation] = useState<Booking | null>(null);
  const branch = config.branches.find((item) => item.id === branchId);
  const service = branch?.services.find((item) => item.id === serviceId);

  useEffect(() => {
    setStartTime('');
    setSlots([]);
    setAvailabilityError('');
    if (!branchId || !serviceId || !date) return;
    const controller = new AbortController();
    setAvailabilityLoading(true);
    request<{ slots: string[] }>(`/api/availability?branchId=${encodeURIComponent(branchId)}&serviceId=${encodeURIComponent(serviceId)}&date=${encodeURIComponent(date)}`, { signal: controller.signal })
      .then((result) => setSlots(result.slots))
      .catch((error: Error) => {
        if (error.name !== 'AbortError') setAvailabilityError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAvailabilityLoading(false);
      });
    return () => controller.abort();
  }, [branchId, serviceId, date, availabilityAttempt]);

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!branch || !service || !startTime) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const result = await request<{ booking: Booking }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({ customerName, customerEmail, branchId, serviceId, date, startTime }),
      });
      setConfirmation(result.booking);
    } catch (error) {
      setSubmitError((error as Error).message);
      if ((error as Error).message.includes('no longer available')) setStartTime('');
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmation) {
    return (
      <section className="confirmation-card" aria-labelledby="confirmation-title">
        <div className="success-mark" aria-hidden="true">✓</div>
        <p className="eyebrow">YOU’RE ON OUR CALENDAR</p>
        <h1 id="confirmation-title">We’ll see you soon.</h1>
        <p className="confirmation-copy">Your appointment is confirmed, {confirmation.customerName.split(' ')[0]}.</p>
        <div className="confirmation-details">
          <div><span>Service</span><strong>{confirmation.serviceName}</strong></div>
          <div><span>Branch</span><strong>{confirmation.branchName}</strong></div>
          <div><span>Date & time</span><strong>{displayDate(confirmation.date)} · {displayTime(confirmation.startTime)}</strong></div>
          <div><span>Appointment number</span><strong>{confirmation.id.slice(0, 8).toUpperCase()}</strong></div>
        </div>
        <p className="fine-print">We’ve saved your appointment. Please keep your appointment number for your records.</p>
        <button className="button button-secondary" type="button" onClick={() => window.location.assign('/')}>Back to Morrow Salon</button>
      </section>
    );
  }

  return (
    <div className="booking-layout">
      <section className="booking-intro">
        <p className="eyebrow">A LITTLE TIME FOR YOU</p>
        <h1>Make room<br />for <em>yourself.</em></h1>
        <p className="intro-copy">A good appointment is a small thing that can change your whole day. Find a time that feels right.</p>
        <div className="intro-note">
          <span className="note-line" aria-hidden="true" />
          <span>Taking appointments<br />Tuesday through Saturday</span>
        </div>
      </section>

      <form className="booking-card" onSubmit={submitBooking}>
        <div className="card-heading">
          <div><p className="eyebrow">BOOK YOUR VISIT</p><h2>Find your appointment</h2></div>
          <span className="step-count">01 — 04</span>
        </div>

        <fieldset className="form-section branch-section">
          <legend><span className="step-number">01</span><span>Choose a branch</span></legend>
          <div className="service-list">
            {config.branches.map((item) => (
              <button
                className={`service-option${branchId === item.id ? ' selected' : ''}`}
                type="button"
                key={item.id}
                aria-pressed={branchId === item.id}
                onClick={() => {
                  setBranchId(item.id);
                  setServiceId('');
                  setDate('');
                  setStartTime('');
                }}
              >
                <span className="service-select-mark" aria-hidden="true">{branchId === item.id ? '✓' : ''}</span>
                <span className="service-info"><strong>{item.name}</strong><small>{item.address} · {item.timeZone}</small></span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="form-section service-section">
          <legend><span className="step-number">02</span><span>Choose your service</span></legend>
          <div className="service-list">
            {branch?.services.map((item) => (
              <button
                className={`service-option${serviceId === item.id ? ' selected' : ''}`}
                type="button"
                key={item.id}
                aria-pressed={serviceId === item.id}
                onClick={() => { setServiceId(item.id); setDate(''); setStartTime(''); }}
              >
                <span className="service-select-mark" aria-hidden="true">{serviceId === item.id ? '✓' : ''}</span>
                <span className="service-info"><strong>{item.name}</strong><small>{item.description}</small></span>
                <span className="service-price"><strong>{price(item.priceCents)}</strong><small>{item.durationMinutes} min</small></span>
              </button>
            ))}
          </div>
          {!branch && <p className="field-hint">Choose a branch first to see its services.</p>}
        </fieldset>

        <fieldset className="form-section">
          <legend><span className="step-number">03</span><span>Choose a date & time</span></legend>
          <label className="field-label" htmlFor="appointment-date">Appointment date</label>
          <input
            id="appointment-date"
            className="date-input"
            type="date"
            min={localDateString()}
            max={(() => { const day = new Date(); day.setDate(day.getDate() + 90); return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`; })()}
            value={date}
            disabled={!service}
            onChange={(event) => { setDate(event.target.value); setStartTime(''); }}
          />
          {!service && <p className="field-hint">Choose a branch and service first to see available times.</p>}
          {service && date && (
            <div className="slot-area" aria-live="polite">
              {availabilityLoading ? <p className="field-hint">Checking times…</p> : availabilityError ? (
                <div className="notice error-notice" role="alert">{availabilityError}<button className="text-button" type="button" onClick={() => setAvailabilityAttempt((attempt) => attempt + 1)}>Try again</button></div>
              ) : slots.length ? (
                <>
                  <p className="field-label slot-label">Available times</p>
                  <div className="time-grid">
                    {slots.map((slot) => (
                      <button className={`time-option${startTime === slot ? ' selected' : ''}`} type="button" key={slot} aria-pressed={startTime === slot} onClick={() => setStartTime(slot)}>{displayTime(slot)}</button>
                    ))}
                  </div>
                </>
              ) : <p className="field-hint">No openings on this date. Try another day.</p>}
            </div>
          )}
        </fieldset>

        <fieldset className="form-section contact-section">
          <legend><span className="step-number">04</span><span>Your details</span></legend>
          <div className="contact-fields">
            <label className="field-label" htmlFor="customer-name">Full name
              <input id="customer-name" autoComplete="name" maxLength={100} required value={customerName} onChange={(event) => setCustomerName(event.target.value)} />
            </label>
            <label className="field-label" htmlFor="customer-email">Email address
              <input id="customer-email" type="email" autoComplete="email" maxLength={254} required value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} />
            </label>
          </div>
          <p className="field-hint">We’ll use these details for your appointment record. Confirmation appears here after booking.</p>
        </fieldset>

        {submitError && <p className="notice error-notice" role="alert">{submitError}</p>}
        <div className="booking-submit-row">
          <div className="booking-total">{service ? <><span>{service.name}</span><strong>{price(service.priceCents)}</strong></> : <span>Select a service to continue</span>}</div>
          <button className="button button-primary" type="submit" disabled={!service || !date || !startTime || !customerName.trim() || !customerEmail.trim() || submitting}>
            {submitting ? 'Saving…' : 'Confirm appointment'} <span aria-hidden="true">→</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function AdminView({ salonName }: { salonName: string }) {
  const [password, setPassword] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void loadBookings(false);
  }, []);

  async function loadBookings(quiet = false) {
    setLoading(true);
    setError('');
    try {
      const result = await request<{ bookings: Booking[] }>('/api/admin/bookings');
      setBookings(result.bookings);
      setSignedIn(true);
    } catch (caught) {
      if (!quiet || (caught as Error).message !== 'Sign in to view bookings.') setError((caught as Error).message);
      setSignedIn(false);
    } finally {
      setLoading(false);
    }
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await request('/api/admin/login', { method: 'POST', body: JSON.stringify({ password }) });
      setPassword('');
      await loadBookings();
    } catch (caught) {
      setError((caught as Error).message);
      setLoading(false);
    }
  }

  async function signOut() {
    try {
      await request('/api/admin/logout', { method: 'POST', body: '{}' });
      setSignedIn(false);
      setBookings([]);
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  return (
    <section className="admin-page">
      <div className="admin-heading">
        <div><p className="eyebrow">SALON TEAM</p><h1>{signedIn ? 'Your bookings' : 'Studio portal'}</h1><p>{signedIn ? `${salonName} · appointment overview` : 'Sign in to see your appointment calendar.'}</p></div>
        {signedIn && <button className="button button-secondary signout-button" type="button" onClick={signOut}>Sign out</button>}
      </div>

      {!signedIn ? (
        <form className="login-card" onSubmit={signIn}>
          <div className="login-mark" aria-hidden="true">m</div>
          <h2>Welcome back</h2>
          <p>Enter the owner password to view bookings.</p>
          <label className="field-label" htmlFor="admin-password">Owner password
            <input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          {error && <p className="notice error-notice" role="alert">{error}</p>}
          <button className="button button-primary login-submit" type="submit" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'} <span aria-hidden="true">→</span></button>
        </form>
      ) : (
        <div className="bookings-panel">
          <div className="bookings-panel-heading"><div><span className="eyebrow">ALL APPOINTMENTS</span><h2>{bookings.length} {bookings.length === 1 ? 'booking' : 'bookings'}</h2></div><button className="text-button" type="button" onClick={() => loadBookings()} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh list'}</button></div>
          {error && <p className="notice error-notice" role="alert">{error}</p>}
          {loading ? <p className="loading-state compact" role="status">Loading bookings…</p> : bookings.length ? (
            <div className="table-scroll">
              <table>
                <thead><tr><th>Date & time</th><th>Customer</th><th>Branch</th><th>Service</th><th>Price</th></tr></thead>
                <tbody>{bookings.map((booking) => (
                  <tr key={booking.id}>
                    <td><strong>{displayDate(booking.date)}</strong><span className="table-subtext">{displayTime(booking.startTime)}–{displayTime(booking.endTime)}</span></td>
                    <td><strong>{booking.customerName}</strong><a className="table-subtext email-link" href={`mailto:${encodeURIComponent(booking.customerEmail)}`}>{booking.customerEmail}</a></td>
                    <td>{booking.branchName}</td>
                    <td>{booking.serviceName}</td>
                    <td>{price(booking.priceCents)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <div className="empty-bookings"><span aria-hidden="true">✳</span><h3>Nothing booked just yet</h3><p>New appointments will appear here as soon as a customer confirms.</p></div>}
        </div>
      )}
    </section>
  );
}

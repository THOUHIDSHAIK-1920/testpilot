import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Film,
  Lock,
  LogOut,
  MapPin,
  Search,
  Sparkles,
  Ticket,
  User as UserIcon,
} from 'lucide-react';
import { getLocAttrs } from './locators';
import type { BookingConfirmation, Movie, Seat, Showtime, SutConfig, User, ViewKey } from './types';

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

export default function App() {
  const [config, setConfig] = useState<SutConfig>({ locatorChange: false, bugInjection: false });
  const [view, setView] = useState<ViewKey>('login');
  const [user, setUser] = useState<User | null>(null);

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Movies state
  const [movies, setMovies] = useState<Movie[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState('all');
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);

  // Showtimes & Seats state
  const [showtimes, setShowtimes] = useState<Showtime[]>([]);
  const [selectedShowtime, setSelectedShowtime] = useState<Showtime | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [ticketPrice, setTicketPrice] = useState<number>(14);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [seatError, setSeatError] = useState('');

  // Payment & Confirmation state
  const [cardHolder, setCardHolder] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [paymentError, setPaymentError] = useState('');
  const [booking, setBooking] = useState<BookingConfirmation | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const v2 = config.locatorChange;
  const bugs = config.bugInjection;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    fetch('/api/config')
      .then((r) => r.json())
      .then((cfg) => {
        const next: SutConfig = {
          locatorChange: params.has('locatorChange')
            ? params.get('locatorChange') === 'true'
            : Boolean(cfg.locatorChange),
          bugInjection: params.has('bugs')
            ? params.get('bugs') === 'true'
            : Boolean(cfg.bugInjection),
        };
        setConfig(next);
        (window as unknown as { __CINEBOOK_CONFIG__?: SutConfig }).__CINEBOOK_CONFIG__ = next;
      })
      .catch(() => {
        const next: SutConfig = {
          locatorChange: params.get('locatorChange') === 'true',
          bugInjection: params.get('bugs') === 'true',
        };
        setConfig(next);
      });
  }, []);

  const apiHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      'x-bug-injection': String(bugs),
    }),
    [bugs]
  );

  const computeTotal = (count: number, unitPrice: number): number => {
    const base = count * Number(unitPrice || 0);
    // BUG-02: Adds erroneous $15 phantom fee when bugInjection is true
    if (bugs && count > 0) {
      return base + 15;
    }
    return base;
  };

  const loadMovies = async (q = searchQuery, genre = genreFilter) => {
    const qs = new URLSearchParams();
    if (q.trim()) qs.set('q', q.trim());
    if (genre && genre !== 'all') qs.set('genre', genre);
    qs.set('bugs', String(bugs));
    const res = await fetch(`/api/movies?${qs.toString()}`);
    const data = await res.json();
    setMovies(data.movies || []);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: apiHeaders,
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLoginError(data.error || 'Invalid email or password.');
        return;
      }
      setUser(data.user);
      await loadMovies('', 'all');
      setView('movies');
    } catch {
      setLoginError('Unable to reach authentication server.');
    }
  };

  const openMovieDetails = async (movieId: number) => {
    const res = await fetch(`/api/movies/${movieId}`);
    const data = await res.json();
    if (data.movie) {
      setSelectedMovie(data.movie);
      setView('movie-details');
    }
  };

  const openShowtimes = async (movieId: number) => {
    const res = await fetch(`/api/movies/${movieId}/showtimes`);
    const data = await res.json();
    setSelectedMovie(data.movie);
    setShowtimes(data.showtimes || []);
    setView('showtimes');
  };

  const openSeatMap = async (showtime: Showtime) => {
    const res = await fetch(`/api/showtimes/${showtime.id}/seats`);
    const data = await res.json();
    setSelectedShowtime(data.showtime);
    setTicketPrice(Number(data.showtime?.ticket_price ?? selectedMovie?.price ?? 14));
    setSeats(data.seats || []);
    setSelectedSeats([]);
    setSeatError('');
    setView('seats');
  };

  const toggleSeat = (seat: Seat) => {
    setSeatError('');
    if (seat.status === 'booked' && !bugs) {
      return;
    }

    if (selectedSeats.includes(seat.seat_label)) {
      setSelectedSeats((prev) => prev.filter((s) => s !== seat.seat_label));
      return;
    }

    // Max 6 seats rule (bypassed in BUG-03)
    if (!bugs && selectedSeats.length >= 6) {
      setSeatError('Maximum 6 seats allowed per booking.');
      return;
    }

    setSelectedSeats((prev) => [...prev, seat.seat_label]);
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError('');
    if (!selectedShowtime || selectedSeats.length === 0) return;

    // Client-side validation (skipped in BUG-07)
    if (!bugs) {
      const cleanCard = cardNumber.replace(/\s+/g, '');
      if (cardHolder.trim().length < 2) {
        setPaymentError('Cardholder name is required.');
        return;
      }
      if (!/^\d{16}$/.test(cleanCard)) {
        setPaymentError('Card number must be 16 digits.');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(expiry.trim())) {
        setPaymentError('Expiry must be in MM/YY format.');
        return;
      }
      if (!/^\d{3}$/.test(cvv.trim())) {
        setPaymentError('CVV must be 3 digits.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: apiHeaders,
        body: JSON.stringify({
          userEmail: user?.email || 'alice@cinebook.com',
          showtimeId: selectedShowtime.id,
          seats: selectedSeats,
          cardHolder,
          cardNumber,
          expiry,
          cvv,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setPaymentError(data.error || 'Payment processing failed.');
        return;
      }
      setBooking(data.booking);
      setView('confirmation');
    } catch {
      setPaymentError('Payment gateway error.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalAmount = computeTotal(selectedSeats.length, ticketPrice);
  const availableCount = seats.filter(
    (s) => s.status === 'available' && !selectedSeats.includes(s.seat_label)
  ).length;
  const bookedCount = seats.filter(
    (s) => s.status === 'booked' && !selectedSeats.includes(s.seat_label)
  ).length;

  const lForm = getLocAttrs('loginForm', v2);
  const lEmail = getLocAttrs('loginEmail', v2);
  const lPass = getLocAttrs('loginPassword', v2);
  const lSubmit = getLocAttrs('loginSubmit', v2);
  const lErr = getLocAttrs('loginError', v2);

  const lSearchInput = getLocAttrs('searchInput', v2);
  const lGenre = getLocAttrs('genreSelect', v2);
  const lSearchBtn = getLocAttrs('searchBtn', v2);
  const lMoviesGrid = getLocAttrs('moviesGrid', v2);
  const lMovieCard = getLocAttrs('movieCard', v2);

  const lDetailsHeading = getLocAttrs('detailsHeading', v2);
  const lDetailsSynopsis = getLocAttrs('detailsSynopsis', v2);
  const lBookShowtimes = getLocAttrs('bookShowtimesBtn', v2);
  const lBackMovies = getLocAttrs('backToMoviesBtn', v2);

  const lShowtimeList = getLocAttrs('showtimeList', v2);

  const lSeatGrid = getLocAttrs('seatGrid', v2);
  const lSeatError = getLocAttrs('seatError', v2);
  const lAvail = getLocAttrs('availableCount', v2);
  const lSel = getLocAttrs('selectedCount', v2);
  const lBooked = getLocAttrs('bookedCount', v2);
  const lTotal = getLocAttrs('totalPrice', v2);
  const lProceed = getLocAttrs('proceedPaymentBtn', v2);

  const lCardHolder = getLocAttrs('cardHolder', v2);
  const lCardNum = getLocAttrs('cardNumber', v2);
  const lCardExp = getLocAttrs('cardExpiry', v2);
  const lCardCvv = getLocAttrs('cardCvv', v2);
  const lPayErr = getLocAttrs('paymentError', v2);
  const lPayTotal = getLocAttrs('paymentTotal', v2);
  const lPayNow = getLocAttrs('payNowBtn', v2);

  const lConfBanner = getLocAttrs('confirmationBanner', v2);
  const lBookRef = getLocAttrs('bookingReference', v2);
  const lConfTotal = getLocAttrs('confirmationTotal', v2);
  const lBookAnother = getLocAttrs('bookAnotherBtn', v2);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow">
              <Film className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold tracking-tight text-white">CineBook Pro</span>
                <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
                  SUT
                </span>
              </div>
              <p className="text-xs text-slate-400">Movie Ticket Booking System Under Test</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {v2 && (
              <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300">
                Locator-Change Mode (v2)
              </span>
            )}
            {bugs && (
              <span className="rounded-full border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300">
                Bug-Injection Mode
              </span>
            )}
            {user && (
              <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs">
                <UserIcon className="h-3.5 w-3.5 text-cyan-400" />
                <span className="text-slate-200">{user.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setUser(null);
                    setView('login');
                  }}
                  className="ml-1 text-slate-400 hover:text-white"
                  title="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {view === 'login' && (
          <section data-page="login" className="mx-auto mt-8 max-w-md rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-2xl">
            <div className="mb-6">
              <h1 className="text-2xl font-bold tracking-tight text-white">Sign in to CineBook Pro</h1>
              <p className="mt-1 text-sm text-slate-400">
                Demo account: <code className="text-cyan-400">alice@cinebook.com</code> /{' '}
                <code className="text-cyan-400">Cinema@123</code>
              </p>
            </div>

            {loginError && (
              <div
                id={lErr.id}
                data-testid={lErr['data-testid']}
                role="alert"
                className={`${lErr.semanticClass} mb-4 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300`}
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <form
              id={lForm.id}
              data-testid={lForm['data-testid']}
              onSubmit={handleLogin}
              className={`${lForm.semanticClass} space-y-4`}
            >
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Email Address</label>
                <input
                  id={lEmail.id}
                  data-testid={lEmail['data-testid']}
                  name="email"
                  type="email"
                  aria-label="Email Address"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`${lEmail.semanticClass} w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none`}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Password</label>
                <input
                  id={lPass.id}
                  data-testid={lPass['data-testid']}
                  name="password"
                  type="password"
                  aria-label="Password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${lPass.semanticClass} w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none`}
                />
              </div>

              <button
                id={lSubmit.id}
                data-testid={lSubmit['data-testid']}
                type="submit"
                aria-label="Sign In"
                className={`${lSubmit.semanticClass} w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500`}
              >
                Sign In
              </button>

              <button
                type="button"
                onClick={() => {
                  setEmail('alice@cinebook.com');
                  setPassword('Cinema@123');
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
              >
                Quick Fill Demo Credentials
              </button>
            </form>
          </section>
        )}

        {view === 'movies' && (
          <section data-page="movies" className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">Now Showing</h1>
                <p className="text-sm text-slate-400">Select a movie to inspect details and reserve seats.</p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    id={lSearchInput.id}
                    data-testid={lSearchInput['data-testid']}
                    type="text"
                    aria-label="Search movies"
                    placeholder="Search movies..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={`${lSearchInput.semanticClass} rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none`}
                  />
                </div>

                <select
                  id={lGenre.id}
                  data-testid={lGenre['data-testid']}
                  aria-label="Filter by genre"
                  value={genreFilter}
                  onChange={(e) => {
                    const nextGenre = e.target.value;
                    setGenreFilter(nextGenre);
                    void loadMovies(searchQuery, nextGenre);
                  }}
                  className={`${lGenre.semanticClass} rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none`}
                >
                  <option value="all">All Genres</option>
                  <option value="Sci-Fi">Sci-Fi</option>
                  <option value="Thriller">Thriller</option>
                  <option value="Action">Action</option>
                  <option value="Drama">Drama</option>
                  <option value="Mystery">Mystery</option>
                  <option value="Animation">Animation</option>
                </select>

                <button
                  id={lSearchBtn.id}
                  data-testid={lSearchBtn['data-testid']}
                  type="button"
                  aria-label="Search"
                  onClick={() => void loadMovies(searchQuery, genreFilter)}
                  className={`${lSearchBtn.semanticClass} rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500`}
                >
                  Search
                </button>
              </div>
            </div>

            <div
              id={lMoviesGrid.id}
              data-testid={lMoviesGrid['data-testid']}
              className={`${lMoviesGrid.semanticClass} grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3`}
            >
              {movies.map((m) => (
                <article
                  key={m.id}
                  data-testid={lMovieCard['data-testid']}
                  data-movie-id={m.id}
                  className={`${lMovieCard.semanticClass} flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/75 p-5 transition hover:border-slate-700`}
                >
                  <div>
                    <div
                      className="mb-4 flex h-28 items-end justify-between rounded-lg p-3.5"
                      style={{ background: `linear-gradient(135deg, ${m.accent}55, #0f172a)` }}
                    >
                      <span className="rounded bg-black/50 px-2 py-0.5 text-xs font-medium text-white">
                        {m.genre}
                      </span>
                      <span className="rounded bg-black/60 px-2 py-0.5 text-xs font-semibold text-amber-300">
                        ★ {m.score}
                      </span>
                    </div>
                    <h2 className="movie-title text-lg font-semibold text-white">{m.title}</h2>
                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-400">
                      <span>{m.duration}</span>
                      <span>•</span>
                      <span>{m.rating}</span>
                      <span>•</span>
                      <span className="font-semibold text-cyan-300">${m.price}.00</span>
                    </div>
                    <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-400">{m.synopsis}</p>
                  </div>

                  <button
                    id={v2 ? `open-film-${m.id}-v2` : `view-movie-${m.id}`}
                    data-testid={v2 ? `open-film-${m.id}-v2` : `view-movie-${m.id}`}
                    data-movie-id={m.id}
                    type="button"
                    aria-label={`View Details for ${m.title}`}
                    onClick={() => void openMovieDetails(m.id)}
                    className={`${
                      v2 ? 'film-details-cta-v2' : 'view-details-btn'
                    } mt-4 w-full rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3 py-2 text-sm font-medium text-indigo-200 transition hover:bg-indigo-500/25`}
                  >
                    View Details
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {view === 'movie-details' && selectedMovie && (
          <section data-page="movie-details" className="mx-auto max-w-3xl space-y-6">
            <button
              id={lBackMovies.id}
              data-testid={lBackMovies['data-testid']}
              type="button"
              aria-label="Back to Movies"
              onClick={() => setView('movies')}
              className={`${lBackMovies.semanticClass} inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white`}
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Movies
            </button>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-7">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="inline-block rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-300">
                    {selectedMovie.genre} • {selectedMovie.rating}
                  </span>
                  <h1
                    id={lDetailsHeading.id}
                    data-testid={lDetailsHeading['data-testid']}
                    className={`${lDetailsHeading.semanticClass} mt-3 text-3xl font-bold text-white`}
                  >
                    {selectedMovie.title}
                  </h1>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-right">
                  <div className="text-xs text-slate-400">Ticket Price</div>
                  <div className="text-xl font-bold text-cyan-400">${selectedMovie.price}.00</div>
                </div>
              </div>

              <p
                id={lDetailsSynopsis.id}
                data-testid={lDetailsSynopsis['data-testid']}
                className={`${lDetailsSynopsis.semanticClass} mt-4 text-sm leading-relaxed text-slate-300`}
              >
                {selectedMovie.synopsis}
              </p>

              <div className="mt-6 grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-slate-500">Director</span>
                  <div className="mt-0.5 font-medium text-slate-200">{selectedMovie.director}</div>
                </div>
                <div>
                  <span className="text-slate-500">Duration</span>
                  <div className="mt-0.5 font-medium text-slate-200">{selectedMovie.duration}</div>
                </div>
                <div>
                  <span className="text-slate-500">Cast</span>
                  <div className="mt-0.5 font-medium text-slate-200">{selectedMovie.cast_members}</div>
                </div>
              </div>

              <button
                id={lBookShowtimes.id}
                data-testid={lBookShowtimes['data-testid']}
                type="button"
                aria-label="Select Showtime"
                onClick={() => void openShowtimes(selectedMovie.id)}
                className={`${lBookShowtimes.semanticClass} mt-6 w-full rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500`}
              >
                Select Showtime
              </button>
            </div>
          </section>
        )}

        {view === 'showtimes' && selectedMovie && (
          <section data-page="showtimes" className="mx-auto max-w-3xl space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-white">Select Showtime</h1>
                <p className="text-sm text-slate-400">
                  {selectedMovie.title} — ${selectedMovie.price}.00 per ticket
                </p>
              </div>
              <button
                id={lBackMovies.id}
                data-testid={lBackMovies['data-testid']}
                type="button"
                onClick={() => setView('movies')}
                className={`${lBackMovies.semanticClass} rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300`}
              >
                Back to Movies
              </button>
            </div>

            <div
              id={lShowtimeList.id}
              data-testid={lShowtimeList['data-testid']}
              className={`${lShowtimeList.semanticClass} space-y-3`}
            >
              {showtimes.map((st) => {
                const isSoldOut = st.sold_out === 1;
                const isDisabled = isSoldOut && !bugs;
                return (
                  <div
                    key={st.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/80 p-5 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{st.theatre_name}</span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-cyan-300">
                          {st.format}
                        </span>
                        {isSoldOut && (
                          <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[11px] font-medium text-rose-300">
                            Sold Out
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" /> {st.theatre_location}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" /> {st.date}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-slate-200">
                          <Clock className="h-3.5 w-3.5" /> {st.time} ({st.screen})
                        </span>
                      </div>
                    </div>

                    <button
                      id={v2 ? `pick-screening-${st.id}-v2` : `select-showtime-${st.id}`}
                      data-testid={v2 ? `pick-screening-${st.id}-v2` : `select-showtime-${st.id}`}
                      data-showtime-id={st.id}
                      type="button"
                      disabled={isDisabled}
                      aria-label={`Choose Seats for ${st.id} at ${st.time}`}
                      onClick={() => void openSeatMap(st)}
                      className={`${
                        v2 ? 'screening-cta-v2' : 'showtime-select-btn'
                      } rounded-lg px-4 py-2 text-sm font-medium transition ${
                        isDisabled
                          ? 'cursor-not-allowed border border-slate-700 bg-slate-800 text-slate-500'
                          : 'bg-indigo-600 text-white hover:bg-indigo-500'
                      }`}
                    >
                      {isSoldOut ? 'Sold Out' : 'Choose Seats'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {view === 'seats' && selectedShowtime && (
          <section data-page="seats" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-white">Select Seats — {selectedMovie?.title}</h1>
                <p className="text-sm text-slate-400">
                  {selectedShowtime.theatre_name} • {selectedShowtime.date} {selectedShowtime.time} • $
                  {ticketPrice}.00 / seat
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span className="h-3 w-3 rounded border border-emerald-500/60 bg-emerald-500/20" /> Available
                </span>
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span className="h-3 w-3 rounded bg-cyan-500" /> Selected
                </span>
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span className="h-3 w-3 rounded bg-rose-900/80 border border-rose-700" /> Booked
                </span>
              </div>
            </div>

            {seatError && (
              <div
                id={lSeatError.id}
                data-testid={lSeatError['data-testid']}
                role="alert"
                className={`${lSeatError.semanticClass} flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300`}
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{seatError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
                <div className="mb-6 rounded-md bg-gradient-to-r from-slate-800 via-indigo-900/50 to-slate-800 py-1.5 text-center text-[11px] font-semibold uppercase tracking-[0.3em] text-slate-300">
                  Auditorium Screen
                </div>

                <div
                  id={lSeatGrid.id}
                  data-testid={lSeatGrid['data-testid']}
                  role="grid"
                  aria-label="10x10 Movie Seat Map"
                  className={`${lSeatGrid.semanticClass} seat-grid-layout`}
                >
                  {ROWS.flatMap((row) =>
                    Array.from({ length: 10 }, (_, i) => i + 1).map((col) => {
                      const label = `${row}${col}`;
                      const seatObj = seats.find((s) => s.seat_label === label) || {
                        seat_label: label,
                        row_label: row,
                        col_num: col,
                        status: 'available' as const,
                      };
                      const isSelected = selectedSeats.includes(label);
                      const effectiveStatus = isSelected ? 'selected' : seatObj.status;
                      const isBookedLocked = seatObj.status === 'booked' && !bugs;

                      return (
                        <button
                          key={label}
                          id={v2 ? `auditorium-seat-${label}-v2` : `seat-${label}`}
                          data-testid={v2 ? `auditorium-seat-${label}-v2` : `seat-${label}`}
                          data-seat={label}
                          data-status={effectiveStatus}
                          type="button"
                          disabled={isBookedLocked}
                          aria-label={`Seat ${label} ${effectiveStatus}`}
                          onClick={() => toggleSeat(seatObj)}
                          className={`${
                            v2 ? 'auditorium-seat-v2' : 'seat-btn'
                          } seat-${effectiveStatus} flex h-9 items-center justify-center rounded-md border text-[11px] font-mono font-semibold transition ${
                            effectiveStatus === 'selected'
                              ? 'border-cyan-300 bg-cyan-500 text-slate-950 shadow-sm shadow-cyan-500/40'
                              : effectiveStatus === 'booked'
                                ? 'cursor-not-allowed border-rose-800/70 bg-rose-950/60 text-rose-400/70'
                                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:border-cyan-400 hover:bg-cyan-500/20'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold text-white">Booking Summary</h2>

                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                      <div className="text-[11px] text-slate-400">Available</div>
                      <div
                        id={lAvail.id}
                        data-testid={lAvail['data-testid']}
                        className={`${lAvail.semanticClass} mt-1 text-lg font-bold text-emerald-400`}
                      >
                        {availableCount}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                      <div className="text-[11px] text-slate-400">Selected</div>
                      <div
                        id={lSel.id}
                        data-testid={lSel['data-testid']}
                        className={`${lSel.semanticClass} mt-1 text-lg font-bold text-cyan-400`}
                      >
                        {selectedSeats.length}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                      <div className="text-[11px] text-slate-400">Booked</div>
                      <div
                        id={lBooked.id}
                        data-testid={lBooked['data-testid']}
                        className={`${lBooked.semanticClass} mt-1 text-lg font-bold text-rose-400`}
                      >
                        {bookedCount}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 text-sm">
                    <div className="flex justify-between text-slate-400">
                      <span>Seats</span>
                      <span className="font-mono text-slate-200">
                        {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None'}
                      </span>
                    </div>
                    <div className="mt-2 flex justify-between text-slate-400">
                      <span>Unit Price</span>
                      <span className="font-mono text-slate-200">${ticketPrice.toFixed(2)}</span>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3">
                      <span className="font-medium text-white">Total Price</span>
                      <span
                        id={lTotal.id}
                        data-testid={lTotal['data-testid']}
                        className={`${lTotal.semanticClass} text-xl font-bold text-cyan-400`}
                      >
                        ${totalAmount.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  id={lProceed.id}
                  data-testid={lProceed['data-testid']}
                  type="button"
                  disabled={selectedSeats.length === 0}
                  aria-label="Proceed to Payment"
                  onClick={() => {
                    setPaymentError('');
                    setView('payment');
                  }}
                  className={`${lProceed.semanticClass} mt-6 w-full rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500`}
                >
                  Proceed to Payment
                </button>
              </div>
            </div>
          </section>
        )}

        {view === 'payment' && selectedShowtime && (
          <section data-page="payment" className="mx-auto max-w-xl rounded-2xl border border-slate-800 bg-slate-900/80 p-7">
            <div className="mb-6 flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h1 className="text-2xl font-bold text-white">Complete Payment</h1>
                <p className="text-xs text-slate-400">
                  {selectedMovie?.title} • Seats: {selectedSeats.join(', ')}
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-400">Amount Due</div>
                <div
                  id={lPayTotal.id}
                  data-testid={lPayTotal['data-testid']}
                  className={`${lPayTotal.semanticClass} text-2xl font-bold text-cyan-400`}
                >
                  ${totalAmount.toFixed(2)}
                </div>
              </div>
            </div>

            {paymentError && (
              <div
                id={lPayErr.id}
                data-testid={lPayErr['data-testid']}
                role="alert"
                className={`${lPayErr.semanticClass} mb-4 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300`}
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{paymentError}</span>
              </div>
            )}

            <form onSubmit={handlePayment} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Cardholder Name</label>
                <input
                  id={lCardHolder.id}
                  data-testid={lCardHolder['data-testid']}
                  name="cardHolder"
                  aria-label="Cardholder Name"
                  placeholder="Alice Johnson"
                  value={cardHolder}
                  onChange={(e) => setCardHolder(e.target.value)}
                  className={`${lCardHolder.semanticClass} w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none`}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Card Number</label>
                <div className="relative">
                  <CreditCard className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    id={lCardNum.id}
                    data-testid={lCardNum['data-testid']}
                    name="cardNumber"
                    aria-label="Card Number"
                    placeholder="4111 1111 1111 1111"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className={`${lCardNum.semanticClass} w-full rounded-lg border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3.5 text-sm text-white focus:border-indigo-500 focus:outline-none`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">Expiry (MM/YY)</label>
                  <input
                    id={lCardExp.id}
                    data-testid={lCardExp['data-testid']}
                    name="expiry"
                    aria-label="Card Expiry"
                    placeholder="12/28"
                    value={expiry}
                    onChange={(e) => setExpiry(e.target.value)}
                    className={`${lCardExp.semanticClass} w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none`}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">CVV</label>
                  <input
                    id={lCardCvv.id}
                    data-testid={lCardCvv['data-testid']}
                    name="cvv"
                    aria-label="Card CVV"
                    placeholder="123"
                    value={cvv}
                    onChange={(e) => setCvv(e.target.value)}
                    className={`${lCardCvv.semanticClass} w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none`}
                  />
                </div>
              </div>

              <button
                {...(lPayNow.id ? { id: lPayNow.id } : {})}
                data-testid={lPayNow['data-testid']}
                type="submit"
                disabled={submitting}
                aria-label="Pay Now"
                className={`${lPayNow.semanticClass} mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500`}
              >
                <Lock className="h-4 w-4" />
                {submitting ? 'Processing Payment...' : 'Pay Now'}
              </button>
            </form>
          </section>
        )}

        {view === 'confirmation' && booking && (
          <section data-page="confirmation" className="mx-auto max-w-xl rounded-2xl border border-slate-800 bg-slate-900/80 p-7">
            {/* BUG-04 omits confirmation banner and booking reference */}
            {!bugs && (
              <div
                id={lConfBanner.id}
                data-testid={lConfBanner['data-testid']}
                role="status"
                className={`${lConfBanner.semanticClass} mb-6 flex items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-emerald-300`}
              >
                <CheckCircle2 className="h-6 w-6 shrink-0" />
                <div>
                  <div className="font-semibold">Booking Confirmed!</div>
                  <div className="text-xs text-emerald-200/80">Your digital movie tickets are ready.</div>
                </div>
              </div>
            )}

            <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/70 p-5 text-sm">
              {!bugs && (
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <span className="text-slate-400">Booking Reference</span>
                  <span
                    id={lBookRef.id}
                    data-testid={lBookRef['data-testid']}
                    className={`${lBookRef.semanticClass} font-mono font-bold text-cyan-300`}
                  >
                    {booking.bookingRef}
                  </span>
                </div>
              )}

              <div className="flex justify-between">
                <span className="text-slate-400">Movie</span>
                <span className="font-medium text-white">{booking.movieTitle}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Theatre</span>
                <span className="text-slate-200">{booking.theatreName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Showtime</span>
                <span className="text-slate-200">{booking.showTime}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Seats</span>
                <span className="font-mono text-cyan-300">{booking.seats.join(', ')}</span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-800 pt-3">
                <span className="font-medium text-white">Total Paid</span>
                <span
                  id={lConfTotal.id}
                  data-testid={lConfTotal['data-testid']}
                  className={`${lConfTotal.semanticClass} text-xl font-bold text-emerald-400`}
                >
                  ${Number(booking.totalPrice).toFixed(2)}
                </span>
              </div>
            </div>

            <button
              id={lBookAnother.id}
              data-testid={lBookAnother['data-testid']}
              type="button"
              aria-label="Book Another Movie"
              onClick={() => {
                setSelectedSeats([]);
                setBooking(null);
                setView('movies');
              }}
              className={`${lBookAnother.semanticClass} mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500`}
            >
              <Ticket className="h-4 w-4" />
              Book Another Movie
            </button>
          </section>
        )}
      </main>
    </div>
  );
}

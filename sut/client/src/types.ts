export type ViewKey =
  | 'login'
  | 'movies'
  | 'movie-details'
  | 'showtimes'
  | 'seats'
  | 'payment'
  | 'confirmation';

export interface SutConfig {
  locatorChange: boolean;
  bugInjection: boolean;
}

export interface User {
  id: number;
  email: string;
  name: string;
}

export interface Movie {
  id: number;
  title: string;
  genre: string;
  duration: string;
  rating: string;
  score: string;
  price: number;
  director: string;
  cast_members: string;
  synopsis: string;
  accent: string;
}

export interface Showtime {
  id: string;
  movie_id: number;
  theatre_id: number;
  theatre_name: string;
  theatre_location: string;
  time: string;
  date: string;
  screen: string;
  format: string;
  sold_out: number;
}

export interface Seat {
  seat_label: string;
  row_label: string;
  col_num: number;
  status: 'available' | 'booked';
}

export interface BookingConfirmation {
  bookingRef: string;
  userEmail: string;
  showtimeId: string;
  movieTitle: string;
  theatreName: string;
  showTime: string;
  seats: string[];
  totalPrice: number;
  status: string;
  createdAt: string;
}

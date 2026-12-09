import { Locator, Page } from '@playwright/test';
import { SelfHealingEngine } from '../fixtures/selfHealing';
import { MovieDetailsPage } from './MovieDetailsPage';
import { MovieListPage } from './MovieListPage';
import { ShowtimePage } from './ShowtimePage';

/**
 * Unified Movie Page Object covering Movie Listing, Movie Details, and Showtime Selection.
 */
export class MoviePage {
  public readonly list: MovieListPage;
  public readonly details: MovieDetailsPage;
  public readonly showtimes: ShowtimePage;

  constructor(page: Page, healer: SelfHealingEngine) {
    this.list = new MovieListPage(page, healer);
    this.details = new MovieDetailsPage(page, healer);
    this.showtimes = new ShowtimePage(page, healer);
  }

  public async searchMovies(query: string): Promise<void> {
    await this.list.searchMovies(query);
  }

  public async filterByGenre(genre: string): Promise<void> {
    await this.list.filterByGenre(genre);
  }

  public async getMovieCount(): Promise<number> {
    return this.list.getMovieCount();
  }

  public async getDisplayedMovieTitles(): Promise<string[]> {
    return this.list.getDisplayedMovieTitles();
  }

  public async openMovieDetails(movieId: number): Promise<void> {
    await this.list.openMovieDetails(movieId);
  }

  public async getTitle(): Promise<string> {
    return this.details.getTitle();
  }

  public async getSynopsis(): Promise<string> {
    return this.details.getSynopsis();
  }

  public async clickSelectShowtime(): Promise<void> {
    await this.details.clickSelectShowtime();
  }

  public async clickBackToMovies(): Promise<void> {
    await this.details.clickBackToMovies();
  }

  public async getShowtimeButton(showtimeId: string): Promise<Locator> {
    return this.showtimes.getShowtimeButton(showtimeId);
  }

  public async selectShowtime(showtimeId: string): Promise<void> {
    await this.showtimes.selectShowtime(showtimeId);
  }

  public async isShowtimeDisabled(showtimeId: string): Promise<boolean> {
    return this.showtimes.isShowtimeDisabled(showtimeId);
  }
}

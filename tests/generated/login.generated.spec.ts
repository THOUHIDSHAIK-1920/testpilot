/**
 * Auto-generated Playwright TypeScript Specification
 * Module: Login
 * Test Cases: TC-002
 */
import { test, expect } from '../../src/fixtures/testFixture';

test.describe("AI Generated — Login Suite", () => {
  test("[TC-002] Authenticate registered user with valid credentials @smoke @regression", async ({
    loginPage,
    moviePage,
    seatSelectionPage,
    paymentPage,
    confirmationPage,
  }) => {
    // Step 1: Open CineBook Pro login screen.
    // Step 2: Enter valid email alice@cinebook.com and password Cinema@123.
    // Step 3: Click Sign In button.
    // Step 4: Verify Now Showing movie catalog loads with 6 movies.

    await loginPage.goto();
    await loginPage.login("alice@cinebook.com", "Cinema@123");
    await moviePage.list.waitForView('movies');
    const movieCount = await moviePage.getMovieCount();
    expect(movieCount).toBe(6);
  });
});

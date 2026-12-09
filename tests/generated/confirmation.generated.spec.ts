/**
 * Auto-generated Playwright TypeScript Specification
 * Module: Confirmation
 * Test Cases: TC-001
 */
import { test, expect } from '../../src/fixtures/testFixture';

test.describe("AI Generated — Confirmation Suite", () => {
  test("[TC-001] Book seats E7 and E8 for Interstellar Odyssey and pay by card @smoke @regression", async ({
    loginPage,
    moviePage,
    seatSelectionPage,
    paymentPage,
    confirmationPage,
  }) => {
    // Step 1: Navigate to CineBook Pro login page and sign in as alice@cinebook.com.
    // Step 2: Select movie "Interstellar Odyssey" and click Select Showtime.
    // Step 3: Choose showtime ST-101 to open the 10x10 seat map.
    // Step 4: Select seats E7 and E8 and verify dynamic total equals $28.00.
    // Step 5: Proceed to Payment, submit valid card details, and verify Booking ID (CB-*) is displayed.

    await loginPage.loginAsDefaultUser();
    await moviePage.openMovieDetails(1);
    await moviePage.clickSelectShowtime();
    await moviePage.selectShowtime("ST-101");
    await seatSelectionPage.selectSeats(["E7","E8"]);
    await seatSelectionPage.proceedToPayment();
    await paymentPage.payWithValidCard('Alice Johnson');
    const banner = await confirmationPage.getConfirmationBanner();
    await expect(banner, 'BUG-04: Booking confirmation banner must be visible').toBeVisible();
    const refLoc = await confirmationPage.getBookingReferenceLocator();
    await expect(refLoc, 'BUG-04: Booking reference CB-* must be displayed').toContainText(/^CB-/);
    const paidTotal = await confirmationPage.getConfirmationTotalText();
    expect(paidTotal, 'BUG-02: Confirmed total paid must match exact seat price').toBe("$28.00");
  });
});

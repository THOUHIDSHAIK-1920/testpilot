/**
 * Auto-generated Playwright TypeScript Specification
 * Module: SeatMap
 * Test Cases: TC-005, TC-003
 */
import { test, expect } from '../../src/fixtures/testFixture';

test.describe("AI Generated — SeatMap Suite", () => {
  test("[TC-005] Prevent selection of already-booked seat A1 on seat map @regression", async ({
    loginPage,
    moviePage,
    seatSelectionPage,
    paymentPage,
    confirmationPage,
  }) => {
    // Step 1: Navigate to 10x10 seat map for ST-101.
    // Step 2: Locate pre-booked seat A1.
    // Step 3: Verify seat A1 has data-status="booked" and disabled state.

    await loginPage.loginAsDefaultUser();
    await moviePage.openMovieDetails(1);
    await moviePage.clickSelectShowtime();
    await moviePage.selectShowtime("ST-101");
    const bookedSeat = await seatSelectionPage.getSeatLocator("A1");
    await expect(bookedSeat, 'BUG-01: Pre-booked seat must be disabled').toBeDisabled();
    await expect(bookedSeat).toHaveAttribute('data-status', 'booked');
  });

  test("[TC-003] Select seats E7, E8 and validate seat map counts and total price @smoke @regression", async ({
    loginPage,
    moviePage,
    seatSelectionPage,
    paymentPage,
    confirmationPage,
  }) => {
    // Step 1: Open seat selection map for Interstellar Odyssey (ST-101).
    // Step 2: Verify initial counts: 86 available, 14 booked, 0 selected.
    // Step 3: Select seats E7, E8.
    // Step 4: Verify selected count is 2 and total price is $28.00.

    await loginPage.loginAsDefaultUser();
    await moviePage.openMovieDetails(1);
    await moviePage.clickSelectShowtime();
    await moviePage.selectShowtime("ST-101");
    const initial = await seatSelectionPage.getSeatCounts();
    expect(initial.totalSeats).toBe(100);
    expect(initial.booked).toBe(14);
    expect(initial.available).toBe(86);
    await seatSelectionPage.selectSeats(["E7","E8"]);
    const updated = await seatSelectionPage.getSeatCounts();
    expect(updated.selected).toBe(2);
    expect(updated.available).toBe(84);
    const totalPrice = await seatSelectionPage.getTotalPriceText();
    expect(totalPrice, 'BUG-02: Total price must equal ticket count x unit price').toBe("$28.00");
  });
});

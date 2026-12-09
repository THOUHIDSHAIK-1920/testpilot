/**
 * Auto-generated Playwright TypeScript Specification
 * Module: Payment
 * Test Cases: TC-004
 */
import { test, expect } from '../../src/fixtures/testFixture';

test.describe("AI Generated — Payment Suite", () => {
  test("[TC-004] Reject card payment with malformed card number and invalid CVV @regression", async ({
    loginPage,
    moviePage,
    seatSelectionPage,
    paymentPage,
    confirmationPage,
  }) => {
    // Step 1: Select seats E7, E8 and click Proceed to Payment.
    // Step 2: Enter invalid 4-digit card number "1234" and 1-digit CVV "9".
    // Step 3: Click Pay Now button.
    // Step 4: Verify payment validation error banner appears and booking is blocked.

    await loginPage.loginAsDefaultUser();
    await moviePage.openMovieDetails(1);
    await moviePage.clickSelectShowtime();
    await moviePage.selectShowtime('ST-101');
    await seatSelectionPage.selectSeats(["E7","E8"]);
    await seatSelectionPage.proceedToPayment();
    await paymentPage.fillPaymentDetails({
      cardHolder: 'Alice Johnson',
      cardNumber: "1234",
      expiry: '12/28',
      cvv: "9",
    });
    await paymentPage.submitPayment();
    const paymentErr = await paymentPage.getPaymentErrorLocator();
    await expect(paymentErr, 'BUG-07: Invalid card details must trigger payment validation error').toBeVisible();
  });
});

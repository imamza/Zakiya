import { test, expect } from '@playwright/test';
import 'dotenv/config';

test.describe('SAT Regression — SAT Sheet Row Creation', () => {

  // Global variables to store session data across handoffs
  let ssrId: string;
  let gamePlanLink: string;
  // Unique value to identify the created row
  const uniqueNote = `AutoTest_${Math.floor(Math.random() * 100)}`;

  test.beforeEach(async ({ page }) => {
    // Ensure base URL exists
    const baseUrl = process.env.BASE_URL || 'https://test.salesforce.com';
    await page.goto(baseUrl);
  });

  test('[C15124699] Verify creating a SAT Sheet row manually by clicking on Create Row by AD User', async ({ page, context }) => {
    
    // ─────────────────────────────────────────────────────────────────────────
    // STEP 1-2: Login with PBK Assignment Desk User
    // ─────────────────────────────────────────────────────────────────────────
    await test.step('Login with PBK Assignment Desk User', async () => {
      const username = process.env.SAT_USERNAME || process.env.STUDIO_USERNAME;
      const password = process.env.SAT_PASSWORD || process.env.STUDIO_PASSWORD;
      
      if (!username || !password) throw new Error('Missing SAT credentials in .env');

      await page.getByLabel('Username').fill(username);
      await page.getByLabel('Password').fill(password);
      await page.getByRole('button', { name: 'Log In' }).click();
      await page.waitForURL(/.*lightning.force.com/, { timeout: 60_000 });
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(3_000);
    });

    // ─────────────────────────────────────────────────────────────────────────
    // STEP 3-4: Navigate to SAT Sheet and filter by "Unpublished" View
    // ─────────────────────────────────────────────────────────────────────────
    await test.step('Navigate to SAT Sheet and select Unpublished View', async () => {
      // Robot fallback text-link navigation
      await page.getByRole('list').getByRole('link', { name: 'SAT Sheet' }).click();
      
      // Date Picker initialization — use today's date (MM/DD/YYYY)
      const now = new Date();
      const todayDate = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}/${now.getFullYear()}`;
      const dateInput = page.locator('lightning-datepicker input');
      await dateInput.click();
      await dateInput.press('Control+a');
      await dateInput.type(todayDate);
      await dateInput.press('Enter');
      await page.waitForTimeout(1_000);
      
      // Select view selector filter container dropdown (options: Unpublished, Master, MATV, Live)
      const viewDropdown = page.locator('.filter-container button').last();
      await viewDropdown.click();
      // Pick the dropdown menu item by data-value attribute
      const unpublishedOption = page.locator('div[data-value="Unpublished"]');
      await unpublishedOption.click();

      // Wait for the table to reload after filter change
      await page.waitForTimeout(3_000);

      // Verify Pico Site Filter context configuration match
      const sitePicklist = page.locator('c-pbk_single-picklist .filter-container').first();
      await expect(sitePicklist).toBeVisible({ timeout: 30_000 });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // STEP 5-7: Create Row Modal Actions
    // ─────────────────────────────────────────────────────────────────────────
    await test.step('Create Row via Modal Layout', async () => {
      // Wait for page to fully load after date selection
      await page.waitForTimeout(3_000);

      const createRowButton = page.getByRole('button', { name: 'Create Row' });
      await expect(createRowButton).toBeVisible();
      await createRowButton.click();

      // Fill modal layout times fields — click away after each to dismiss dropdown
      const deskNotesTextarea = page.locator('textarea').first();

      const startInput = page.locator('div').filter({ hasText: /^Start$/ }).locator('input[placeholder="HH:MM"]');
      await startInput.fill('02:15');
      // Dismiss dropdown by clicking on notes textarea via raw coordinates
      let box = await deskNotesTextarea.boundingBox();
      if (box) { await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); }
      await page.waitForTimeout(300);

      const openInput = page.locator('div').filter({ hasText: /^Open$/ }).locator('input[placeholder="HH:MM"]');
      await openInput.fill('01:15');
      // Dismiss dropdown by clicking on notes textarea via raw coordinates
      box = await deskNotesTextarea.boundingBox();
      if (box) { await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); }
      await page.waitForTimeout(300);

      const endInput = page.locator('div').filter({ hasText: /^End$/ }).locator('input[placeholder="HH:MM"]');
      await endInput.fill('03:15');
      // Dismiss dropdown by clicking on notes textarea via raw coordinates
      box = await deskNotesTextarea.boundingBox();
      if (box) { await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); }
      await page.waitForTimeout(300);

      // Setup inputs and Combobox targets (Robot mapping values)
      // Try multiple selector strategies for the BUND combobox
      const combobox = page.locator('lightning-combobox button, lightning-base-combobox button, select, [role="listbox"]').first();
      if (await combobox.isVisible({ timeout: 10_000 }).catch(() => false)) {
        await page.getByText('BUND', { exact: true }).first().click();
      }

      // Affiliate/Station input
      const affiliateInput = page.locator('input[placeholder="None"]').nth(2);
      if (await affiliateInput.isVisible({ timeout: 5_000 }).catch(() => false)) {
        await affiliateInput.fill('KABC');
        await page.getByText('KABC', { exact: true }).first().click();
      }

      // Field notes description population — use unique value
      if (await deskNotesTextarea.isVisible({ timeout: 5_000 }).catch(() => false)) {
        await deskNotesTextarea.fill(uniqueNote);
      }

      await page.getByRole('button', { name: 'Save' }).click();
    });

    // ─────────────────────────────────────────────────────────────────────────
    // STEP: Verify created row via search
    // ─────────────────────────────────────────────────────────────────────────
    await test.step('Search and verify the created row', async () => {
      // Wait for the table to refresh after save
      await page.waitForTimeout(2_000);

      // Use the search/filter input to find the row by the unique value
      const searchInput = page.getByPlaceholder('Start typing to filter the list...');
      await expect(searchInput).toBeVisible({ timeout: 15_000 });
      await searchInput.clear();
      await searchInput.fill(uniqueNote);

      // Wait for the filtered results
      await page.waitForTimeout(1_500);

      // Verify the row with our unique value appears in the table
      const matchingRow = page.locator('table tbody tr').filter({ hasText: uniqueNote }).first();
      await expect(matchingRow).toBeVisible({ timeout: 15_000 });

      // 1. Check the "Select All" checkbox
      const selectAll = page.locator('th input[type="checkbox"], th .slds-checkbox input, thead input[type="checkbox"]').first();
      await selectAll.check({ force: true });
      await page.waitForTimeout(500);

      // 2. Click the delete button
      const deleteBtn = page.getByTestId('pbk-delete-sat-sheet-rows-button-btn-delete');
      await expect(deleteBtn).toBeVisible({ timeout: 5_000 });
      await deleteBtn.click();
      await page.waitForTimeout(1_000);

      // 3. Click "Yes" on the confirmation popup
      const yesButton = page.getByRole('button', { name: 'Yes' });
      await expect(yesButton).toBeVisible({ timeout: 5_000 });
      await yesButton.click();
      await page.waitForTimeout(1_000);

      // Screenshot after deletion
      await page.screenshot({ path: `test-results/artifacts/sat-row-deleted-${Date.now()}.png`, fullPage: true });
    });
  });
});

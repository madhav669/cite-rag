import { test, expect } from '@playwright/test';

test.describe('CiteRAG Workspace E2E', () => {
  test('streams grounded answer with clickable citations, ingests doc, and passes CI evals', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'CiteRAG Workspace' })).toBeVisible();

    // 1. Stream grounded answer
    await page.getByRole('button', { name: 'Ask Workspace' }).click();
    await expect(page.getByText(/Groundedness \d+%/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Inspect citation 1' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Inspect citation 1' }).first().click();
    await expect(page.locator('.evidence-item.active')).toBeVisible();

    // 2. Test abstention on out-of-scope question
    await page.getByLabel('Ask workspace question').fill('What is the Mars orbital tourism forecast?');
    await page.getByRole('button', { name: 'Ask Workspace' }).click();
    await expect(page.getByText('Abstained (Low Evidence)')).toBeVisible();

    // 3. Ingest new document
    await page.getByRole('tab', { name: /Document Corpus/ }).click();
    await page.getByLabel('Document Title').fill('Passkey Spec');
    await page
      .getByLabel('Document Markdown Content')
      .fill('# Passkeys\nWebAuthn passkeys use hardware-backed credentials.');
    await page.getByRole('button', { name: 'Ingest & Re-Index' }).click();
    await expect(page.getByText('Passkey Spec')).toBeVisible();

    // 4. Run CI Eval Suite
    await page.getByRole('tab', { name: 'CI Eval Pipeline' }).click();
    await page.getByRole('button', { name: 'Run Golden Eval Suite' }).click();
    await expect(page.getByText(/CI Gate Passed/)).toBeVisible();

    expect(errors).toEqual([]);
  });
});

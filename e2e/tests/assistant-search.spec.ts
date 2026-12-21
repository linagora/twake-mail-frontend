import { randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import { AssistantPage, LoginPage, SearchPage } from "../pages";
import { expectNoA11yViolations } from "../support/a11y";
import { expect, test } from "../support/fixtures";
import type { JmapClient } from "../support/jmap";

/**
 * The assistant card above the results of a search, against a Harness stubbed in the
 * browser (`page.route`): the `oidc` suite (support/suites.ts), where `ASSISTANT_API_URL` is
 * set (docker/app-env-oidc.js) and the sign-in gives the bearer token the Harness expects.
 *
 *   E2E_OIDC=1 E2E_APP_ENV=docker/app-env-oidc.js ./scripts/start.sh
 *   E2E_SUITE=oidc npx playwright test tests/assistant-search.spec.ts
 */

const ALICE = "alice@example.com";
const ANSWER = "I found 1 invoice from your accountant.";
const PENDING = { id: "pc-1", request: "Archive 1 email?" };

/** Mails one email to the Dex account, under a subject only this test searches for */
async function mailAlice(jmap: JmapClient): Promise<string> {
  const word = `invoice${randomUUID().slice(0, 8)}`;
  await jmap.sendEmail({
    to: ALICE,
    subject: `Your ${word}`,
    text: `The ${word} is attached`,
  });
  return word;
}

/** Signs in with the SSO, stubs the Harness, and searches for `word` with the keyboard */
async function searchFor(
  page: Page,
  word: string,
): Promise<{ assistant: AssistantPage; search: SearchPage }> {
  const assistant = new AssistantPage(page);
  // The app origin is known once a page is loaded: sign in first, then stub
  await new LoginPage(page).loginWithDex();
  await assistant.stubHarness({
    chat: [
      { answer: ANSWER },
      { answer: "I can archive it.", pending_call: PENDING },
    ],
    approve: { answer: "Done: 1 email archived." },
    refuse: { answer: "Fine, nothing was archived." },
  });
  const search = await new SearchPage(page).search(word);
  return { assistant, search };
}

test.describe("ASSIST the assistant above the results of a search", () => {
  test("ASSIST-01 a search shows its results and, above them, the card with the answer of the assistant", async ({
    page,
    jmap,
  }) => {
    const word = await mailAlice(jmap);

    const { assistant, search } = await searchFor(page, word);

    await expect(search.emailList.getByTestId("email-list-item")).toHaveCount(
      1,
    );
    await expect(assistant.card).toBeVisible();
    await expect(assistant.card).toContainText(ANSWER);
    // The card is above the list, and the search field is the plain one
    const card = await assistant.card.boundingBox();
    const list = await search.emailList.boundingBox();
    expect(card?.y).toBeLessThan(list?.y ?? 0);
    await expect(page.getByTestId("assistant-button")).toHaveCount(0);
    // It does not take the focus from the user
    expect(
      await assistant.card.evaluate((el) =>
        el.contains(document.activeElement),
      ),
    ).toBe(false);
    await expect.poll(() => assistant.chatRequests.length).toBe(1);
    expect(assistant.chatRequests[0]).toEqual({
      path: "/v1/chat",
      authorization: expect.stringMatching(/^Bearer .+/),
      body: { message: expect.stringContaining(word) },
    });
    expect(assistant.chatRequests[0]?.body).not.toHaveProperty("session_id");
  });

  test("ASSIST-02 a quick action then Allow, with the keyboard only, approve the action of the assistant", async ({
    page,
    jmap,
  }) => {
    const word = await mailAlice(jmap);
    const { assistant } = await searchFor(page, word);
    await expect(assistant.card).toContainText(ANSWER);

    await assistant.quickAction("What do I need to do?").focus();
    await page.keyboard.press("Enter");

    await expect(assistant.card).toContainText(PENDING.request);
    await expect(assistant.allowButton).toBeVisible();
    await expect(assistant.refuseButton).toBeVisible();
    await assistant.allowButton.focus();
    await page.keyboard.press("Enter");

    await expect(assistant.card).toContainText("Done: 1 email archived.");
    await expect(assistant.allowButton).toHaveCount(0);
    await expect(assistant.replyInput).toBeFocused();
    expect(assistant.requests.map((request) => request.path)).toEqual([
      "/v1/chat",
      "/v1/chat",
      "/v1/pending-calls/pc-1/approve",
    ]);
    // The second question goes on the session of the first
    expect(assistant.chatRequests[1]?.body).toEqual({
      message: expect.any(String),
      session_id: "sess-1",
    });
  });

  test("ASSIST-03 a folded card stays folded after a reload, and sends nothing", async ({
    page,
    jmap,
  }) => {
    const word = await mailAlice(jmap);
    const { assistant, search } = await searchFor(page, word);
    await expect(assistant.card).toContainText(ANSWER);

    await assistant.toggle.click();
    await expect(assistant.toggle).toHaveAttribute("aria-expanded", "false");
    const before = assistant.requests.length;

    await page.reload();
    await search.expectResults();

    await expect(assistant.toggle).toHaveAttribute("aria-expanded", "false");
    // More than the 600 ms the card waits before it asks
    await page.waitForTimeout(1000);
    expect(assistant.requests).toHaveLength(before);

    await assistant.toggle.click();
    await expect(assistant.toggle).toHaveAttribute("aria-expanded", "true");
    await expect(assistant.card).toContainText(ANSWER);
  });

  test("ASSIST-04 axe on the results with the card, its quick actions and its request to approve", async ({
    page,
    jmap,
  }) => {
    const word = await mailAlice(jmap);
    const { assistant } = await searchFor(page, word);
    await expect(assistant.card).toContainText(ANSWER);
    await expectNoA11yViolations(page);

    await assistant.quickAction("What do I need to do?").click();
    await expect(assistant.allowButton).toBeVisible();

    await expectNoA11yViolations(page);
  });
});

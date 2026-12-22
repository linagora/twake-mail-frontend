import {
  ComposerPage,
  ConversationPage,
  LabelModals,
  LoginPage,
} from "../pages";
import type { MailboxPage } from "../pages";
import { expectNoA11yViolations } from "../support/a11y";
import { expect, test } from "../support/fixtures";
import type { JmapClient } from "../support/jmap";
import type { E2EUser } from "../support/users";
import type { WebAdminClient } from "../support/webadmin";

/**
 * Restricted distribution ("diffusion restreinte", docs/restricted-distribution.md):
 * the feature shows only for an account holding the read-only `dr` label; a
 * restricted email carries the `dr` keyword and the
 * `X-Twake-Restricted-Distribution` header, which the James of the stack
 * (docker/james/mailetcontainer.xml) turns into the `dr` keyword of local
 * recipients, and bounces for recipients outside the platform.
 */

const HEADER = "X-Twake-Restricted-Distribution";
const HEADER_PROPERTY = `header:${HEADER}:asText`;
const LABEL = "Diffusion restreinte";
const BANNER = "email-restricted-distribution-banner";
const OPTION = "composer-restricted-distribution-item";
const CHIP = "composer-restricted-distribution-chip";

/** The read-only `dr` label, as the administrator provisions it */
async function provision(
  webadmin: WebAdminClient,
  ...accounts: E2EUser[]
): Promise<void> {
  for (const account of accounts) {
    await webadmin.createLabel(account.email, {
      keyword: "dr",
      displayName: LABEL,
      color: "#e53935",
      readOnly: true,
    });
  }
}

/** A restricted email sent by another client: the header only */
async function sendRestricted(
  sender: JmapClient,
  input: { to: string[]; cc?: string[]; subject: string },
): Promise<void> {
  await sender.sendEmail({
    to: input.to,
    cc: input.cc,
    subject: input.subject,
    text: "Not to be spread outside its recipients",
    headers: { [HEADER]: "true" },
  });
}

interface Received {
  id: string;
  keywords: Record<string, boolean>;
  [HEADER_PROPERTY]: string | null;
}

/** An email of a folder with its keywords and the header */
async function received(
  jmap: JmapClient,
  subject: string,
  role: "inbox" | "sent" | "drafts" = "inbox",
): Promise<Received> {
  const { id } = await jmap.waitForEmail({ subject, mailboxRole: role });
  const [got] = await jmap.request([
    [
      "Email/get",
      {
        accountId: await jmap.accountId(),
        ids: [id],
        properties: ["keywords", HEADER_PROPERTY],
      },
      "g",
    ],
  ]);
  const [email] = (got?.[1].list ?? []) as Received[];
  if (email === undefined) throw new Error(`"${subject}" not read back`);
  return email;
}

async function openReceived(
  mailbox: MailboxPage,
  subject: string,
): Promise<ReturnType<MailboxPage["openEmail"]>> {
  await expect(mailbox.emailRow(subject)).toBeVisible();
  return mailbox.openEmail(subject);
}

test.describe("DR restricted distribution", () => {
  test.use({ emailsOneByOne: true });

  test("DR-01 without the dr label, nothing of it shows, even on an email with the keyword", async ({
    page,
    user,
    users,
    jmapFor,
  }) => {
    const sender = await users.create({ prefix: "alice" });
    await sendRestricted(jmapFor(sender), {
      to: [user.email],
      subject: "DR without the label",
    });
    const mailbox = await new LoginPage(page).loginAs(user);

    const email = await openReceived(mailbox, "DR without the label");
    await expect(email.forwardButton).toBeVisible();
    await expect(page.getByTestId(BANNER)).toHaveCount(0);

    const composer = await mailbox.compose();
    await composer.moreButton.click();
    await expect(
      page.getByTestId("composer-mark-important-item"),
    ).toBeVisible();
    await expect(page.getByTestId(OPTION)).toHaveCount(0);
  });

  test("DR-02 a restricted email is sent with the header, the label in Sent and at the recipient", async ({
    page,
    user,
    users,
    webadmin,
    jmap,
    jmapFor,
  }) => {
    const bob = await users.create({ prefix: "bob" });
    await provision(webadmin, user, bob);
    const subject = "Sent in restricted distribution";
    const mailbox = await new LoginPage(page).loginAs(user);
    const composer = await mailbox.compose();
    await composer.fill({ to: [bob.email], subject, body: "Keep it here" });

    await composer.moreButton.click();
    const option = page.getByTestId(OPTION);
    await expect(option).toHaveAttribute("aria-checked", "false");
    await option.click();
    await expect(mailbox.toast).toContainText(
      "Restricted distribution is enabled",
    );
    await expect(composer.root.getByTestId(CHIP)).toHaveText(
      "Restricted distribution",
    );
    await composer.moreButton.click();
    await expect(option).toHaveAttribute("aria-checked", "true");
    await expectNoA11yViolations(page);
    await page.keyboard.press("Escape");
    await composer.send();

    const atBob = await received(jmapFor(bob), subject);
    expect(atBob.keywords).toMatchObject({ dr: true });
    expect(atBob[HEADER_PROPERTY]).toBe("true");
    const inSent = await received(jmap, subject, "sent");
    expect(inSent.keywords).toMatchObject({ dr: true });
    await mailbox.openFolder({ role: "sent" });
    await expect(
      mailbox.emailRow(subject).getByTestId("label-chip"),
    ).toContainText(LABEL);
  });

  test("DR-03 the option turned off again sends an ordinary email", async ({
    page,
    user,
    users,
    webadmin,
    jmapFor,
  }) => {
    const bob = await users.create({ prefix: "bob" });
    await provision(webadmin, user, bob);
    const subject = "Restricted, then not";
    const mailbox = await new LoginPage(page).loginAs(user);
    const composer = await mailbox.compose();
    await composer.fill({ to: [bob.email], subject, body: "Free to share" });

    for (const state of ["enabled", "disabled"] as const) {
      await composer.moreButton.click();
      await page.getByTestId(OPTION).click();
      await expect(mailbox.toast).toContainText(
        `Restricted distribution is ${state}`,
      );
    }
    await expect(composer.root.getByTestId(CHIP)).toHaveCount(0);
    await composer.send();

    const atBob = await received(jmapFor(bob), subject);
    expect(atBob.keywords).not.toHaveProperty("dr");
    expect(atBob[HEADER_PROPERTY]).toBe(null);
  });

  test("DR-04 a restricted email shows its label and banner, and offers neither Forward, Print nor Edit as new", async ({
    page,
    user,
    users,
    webadmin,
    jmapFor,
  }) => {
    const alice = await users.create({ prefix: "alice" });
    await provision(webadmin, alice, user);
    await sendRestricted(jmapFor(alice), {
      to: [user.email],
      subject: "Read only here",
    });
    const mailbox = await new LoginPage(page).loginAs(user);
    await expect(
      mailbox.emailRow("Read only here").getByTestId("label-chip"),
    ).toContainText(LABEL);

    const email = await openReceived(mailbox, "Read only here");
    const banner = page.getByTestId(BANNER);
    await expect(banner).toContainText("Restricted distribution");
    await expect(banner).toContainText(
      "This message can be neither forwarded nor printed.",
    );
    await expect(email.replyButton).toBeVisible();
    await expect(email.forwardButton).toHaveCount(0);

    const menu = await email.openMoreMenu();
    await expect(menu.getByTestId("email-action-reply")).toBeVisible();
    await expect(menu.getByTestId("email-action-download-eml")).toBeVisible();
    for (const action of ["forward", "print", "edit-as-new"]) {
      await expect(menu.getByTestId(`email-action-${action}`)).toHaveCount(0);
    }
    await page.keyboard.press("Escape");
    await expectNoA11yViolations(page);
  });

  test("DR-05 neither the context menu nor the F shortcut forwards a restricted email", async ({
    page,
    user,
    users,
    webadmin,
    jmapFor,
  }) => {
    const alice = await users.create({ prefix: "alice" });
    await provision(webadmin, alice, user);
    await sendRestricted(jmapFor(alice), {
      to: [user.email],
      subject: "No way out",
    });
    const mailbox = await new LoginPage(page).loginAs(user);
    await expect(mailbox.emailRow("No way out")).toBeVisible();

    const menu = await mailbox.openEmailMenu("No way out", {
      rightClick: true,
    });
    await expect(menu.getByTestId("email-action-reply")).toBeVisible();
    await expect(menu.getByTestId("email-action-forward")).toHaveCount(0);
    await expect(menu.getByTestId("email-action-edit-as-new")).toHaveCount(0);
    await page.keyboard.press("Escape");

    const email = await mailbox.openEmail("No way out");
    await email.subject.focus();
    await page.keyboard.press("f");
    // "r" opens the reply: F did nothing before it
    await page.keyboard.press("r");
    const composer = new ComposerPage(page);
    await expect(composer.subjectInput).toHaveValue("Re: No way out");
    await expect(page.getByTestId("composer")).toHaveCount(1);
  });

  test("DR-06 the dr label can be neither added, removed, edited nor deleted by hand", async ({
    page,
    user,
    users,
    webadmin,
    jmap,
    jmapFor,
  }) => {
    const alice = await users.create({ prefix: "alice" });
    await provision(webadmin, alice, user);
    const work = await jmap.createLabel("Work");
    await sendRestricted(jmapFor(alice), {
      to: [user.email],
      subject: "Labelled restricted",
    });
    await jmapFor(alice).sendEmail({
      to: user.email,
      subject: "Ordinary one",
      text: "Hi",
    });
    const mailbox = await new LoginPage(page).loginAs(user);

    // Its chip has no remove button
    let email = await openReceived(mailbox, "Labelled restricted");
    const chip = email.root
      .getByTestId("label-chip")
      .filter({ hasText: LABEL });
    await expect(chip).toBeVisible();
    await expect(chip.getByRole("button")).toHaveCount(0);
    // "Label as" offers the other labels only
    await email.runAction("label-as");
    const items = page.getByTestId("email-action-label-item");
    await expect(items).toHaveText(["Work"]);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await mailbox.openFolder({ role: "inbox" });

    // Nor on another email
    email = await openReceived(mailbox, "Ordinary one");
    await email.runAction("label-as");
    await expect(items).toHaveText(["Work"]);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");

    // The label of the sidebar has no actions, unlike the others
    const labels = new LabelModals(page);
    await expect(labels.item(LABEL)).toBeVisible();
    await expect(
      labels.item(LABEL).getByTestId("label-item-menu-button"),
    ).toHaveCount(0);
    await expect(
      labels.item(work.displayName).getByTestId("label-item-menu-button"),
    ).toHaveCount(1);
  });

  test("DR-07 an answer is restricted, cannot be made ordinary, and takes no new recipient", async ({
    page,
    user,
    users,
    webadmin,
    jmapFor,
  }) => {
    const alice = await users.create({ prefix: "alice" });
    const carol = await users.create({ prefix: "carol" });
    await provision(webadmin, alice, user, carol);
    await sendRestricted(jmapFor(alice), {
      to: [user.email],
      cc: [carol.email],
      subject: "Answer within",
    });
    const mailbox = await new LoginPage(page).loginAs(user);
    const email = await openReceived(mailbox, "Answer within");
    const composer = await email.replyAll();

    await expect(composer.root.getByTestId(CHIP)).toHaveText(
      "Restricted distribution, required by the original message",
    );
    await composer.showRecipients().catch(() => undefined);
    await expect(composer.recipients("to")).toHaveText([alice.email]);
    await expect(composer.recipients("cc")).toHaveText([carol.email]);
    // No field to type an address in, nor a line to open
    await expect(composer.recipientInput("to")).toHaveCount(0);
    await expect(composer.recipientInput("cc")).toHaveCount(0);
    await expect(
      composer.root.getByTestId("composer-show-bcc-button"),
    ).toHaveCount(0);

    await composer.moreButton.click();
    const option = page.getByTestId(OPTION);
    await expect(option).toHaveAttribute("aria-checked", "true");
    await expect(option).toHaveAttribute("aria-disabled", "true");
    await expect(option).toContainText("Required by the original message");
    await expect(page.getByTestId("composer-save-template-item")).toHaveCount(
      0,
    );
    await expect(page.getByTestId("composer-print-item")).toHaveCount(0);
    // Clicked, it stays on (the menu closes)
    await option.click({ force: true });
    await expect(option).toBeHidden();
    await composer.moreButton.click();
    await expect(option).toHaveAttribute("aria-checked", "true");
    await expectNoA11yViolations(page);
    await page.keyboard.press("Escape");
    await expect(option).toBeHidden();

    // A recipient may be taken out
    const carolChip = composer
      .recipients("cc")
      .filter({ hasText: carol.email });
    await carolChip.focus();
    await page.keyboard.press("Delete");

    await expect(composer.recipients("cc")).toHaveCount(0);
    await composer.send();

    const answer = await received(jmapFor(alice), "Re: Answer within");
    expect(answer.keywords).toMatchObject({ dr: true });
    expect(answer[HEADER_PROPERTY]).toBe("true");
    await expect
      .poll(async () =>
        (
          await jmapFor(carol).queryEmails({
            inMailbox: (await jmapFor(carol).findMailboxByRole("inbox")).id,
          })
        ).map((found) => found.subject),
      )
      .toEqual(["Answer within"]);
  });

  test("DR-08 a draft of an answer keeps its lock once reopened", async ({
    page,
    user,
    users,
    webadmin,
    jmap,
    jmapFor,
  }) => {
    const alice = await users.create({ prefix: "alice" });
    await provision(webadmin, alice, user);
    await sendRestricted(jmapFor(alice), {
      to: [user.email],
      subject: "Draft within",
    });
    await page.clock.install();
    const mailbox = await new LoginPage(page).loginAs(user);
    let composer = await (await openReceived(mailbox, "Draft within")).reply();
    // Loaded, the original read: the idle jump of the clock would time out a
    // request still running
    await expect(composer.editor).toBeFocused();
    await expect(composer.root.getByTestId(CHIP)).toBeVisible();
    await page.keyboard.type("To finish later");
    await composer.idle();
    await expect(composer.saveStatus).toHaveText("Draft saved", {
      timeout: 10_000,
    });
    await composer.close();
    await expect(composer.root).toBeHidden();

    const draft = await received(jmap, "Re: Draft within", "drafts");
    expect(draft.keywords).toMatchObject({ dr: true });
    expect(draft[HEADER_PROPERTY]).toBe("true");

    await mailbox.openFolder({ role: "drafts" });
    await mailbox.emailRowLink("Re: Draft within").click();
    composer = new ComposerPage(page);
    await expect(composer.editor).toContainText("To finish later");
    await expect(composer.root.getByTestId(CHIP)).toHaveText(
      "Restricted distribution, required by the original message",
    );
    await expect(composer.recipientInput("to")).toHaveCount(0);
    await composer.moreButton.click();
    await expect(page.getByTestId(OPTION)).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  test("DR-09 a restricted email reaches the platform only: the address outside bounces", async ({
    page,
    user,
    users,
    webadmin,
    jmap,
    jmapFor,
  }) => {
    const bob = await users.create({ prefix: "bob" });
    await provision(webadmin, user, bob);
    const subject = "Not beyond the platform";
    const mailbox = await new LoginPage(page).loginAs(user);
    const composer = await mailbox.compose();
    await composer.fill({
      to: [bob.email, "someone@elsewhere.test"],
      subject,
      body: "Inside only",
    });
    await composer.moreButton.click();
    await page.getByTestId(OPTION).click();
    await composer.send();

    expect((await received(jmapFor(bob), subject)).keywords).toMatchObject({
      dr: true,
    });
    const bounce = await jmap.waitForEmail({
      subject: `Re: ${subject}`,
      timeout: 30_000,
    });
    const [got] = await jmap.request([
      [
        "Email/get",
        {
          accountId: await jmap.accountId(),
          ids: [bounce.id],
          properties: ["preview"],
        },
        "g",
      ],
    ]);
    const [{ preview = "" } = {}] = (got?.[1].list ?? []) as {
      preview?: string;
    }[];
    expect(preview).toContain(
      "This email is in restricted distribution: it cannot be sent outside the platform.",
    );
  });
});

test.describe("DR restricted distribution in a conversation", () => {
  test("DR-10 each message of a conversation is judged on its own keywords", async ({
    page,
    user,
    users,
    webadmin,
    jmap,
    jmapFor,
  }) => {
    const alice = await users.create({ prefix: "alice" });
    await provision(webadmin, alice, user);
    const aliceJmap = jmapFor(alice);
    await aliceJmap.sendEmail({
      to: user.email,
      subject: "Mixed thread",
      text: "An ordinary start",
    });
    const first = await jmap.waitForEmail({ subject: "Mixed thread" });
    const [got] = await jmap.request([
      [
        "Email/get",
        {
          accountId: await jmap.accountId(),
          ids: [first.id],
          properties: ["messageId"],
        },
        "g",
      ],
    ]);
    const [{ messageId = [] } = {}] = (got?.[1].list ?? []) as {
      messageId?: string[];
    }[];
    await aliceJmap.sendEmail({
      to: user.email,
      subject: "Re: Mixed thread",
      text: "A restricted follow up",
      headers: {
        [HEADER]: "true",
        "In-Reply-To": `<${messageId[0] ?? ""}>`,
        References: `<${messageId[0] ?? ""}>`,
      },
    });
    await jmap.waitForEmail({ subject: "Re: Mixed thread" });
    const mailbox = await new LoginPage(page).loginAs(user);

    await mailbox.emailRow("Re: Mixed thread").click();
    const conversation = await new ConversationPage(page).expectLoaded(
      "Re: Mixed thread",
    );
    // Oldest first, both expanded (their headers do not tell them apart)
    await expect(conversation.messages).toHaveCount(2);
    const ordinary = conversation.messages.first();
    const restricted = conversation.messages.last();
    await expect(restricted.getByTestId(BANNER)).toBeVisible();
    await expect(ordinary.getByTestId(BANNER)).toHaveCount(0);

    const restrictedMenu = await conversation.openMore(restricted);
    await expect(
      restrictedMenu.getByTestId("email-action-forward"),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    const ordinaryMenu = await conversation.openMore(ordinary);
    await expect(
      ordinaryMenu.getByTestId("email-action-forward"),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expectNoA11yViolations(page);
  });
});

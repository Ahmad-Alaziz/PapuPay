import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Use only a migrated, disposable PostgreSQL database. The immutable ledger
// and programme history intentionally survive this test. Never use real email.
const url = process.env.PAPUPAY_CARDS_TEST_DATABASE_URL;
const { cookies, invites, logins } = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  invites: new Map<string, string>(),
  logins: new Map<string, { link: URL; code: string }>(),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    delete: ({ name }: { name: string }) => cookies.delete(name),
    get: (name: string) => ({ value: cookies.get(name) }),
    set: (name: string, value: string) => cookies.set(name, value),
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/merchant/email", () => ({
  sendLoginEmail: async (email: string, _locale: string, link: string, code: string) => {
    logins.set(email, { link: new URL(link), code });
  },
  sendInvitationEmail: async (email: string, _locale: string, link: string) => {
    invites.set(email, new URL(link).pathname.split("/").at(-1)!);
  },
}));
vi.mock("./wallet-push", () => ({ pushWalletUpdates: vi.fn() }));

describe.skipIf(!url)("merchant launch rehearsal (PostgreSQL)", () => {
  beforeAll(() => {
    vi.stubEnv("DATABASE_URL", url);
    vi.stubEnv("DIRECT_URL", url);
    vi.stubEnv("PAPUPAY_SECRETS_KEY", randomBytes(32).toString("base64"));
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://papupay.test");
  });
  afterAll(async () => {
    const { db } = await import("@/merchant/db");
    await db.$disconnect();
    vi.unstubAllEnvs();
  });

  it("onboards a merchant, publishes an offer, scopes staff and serves a real guest card", async () => {
    const { db } = await import("@/merchant/db");
    const { startSession } = await import("@/merchant/auth/session");
    const { requireOrganization } = await import("@/merchant/auth/organization");
    const { createOrganization, createVenue } = await import("@/merchant/actions/admin");
    const { inviteMember, acceptInvitation } = await import("@/merchant/actions/invitations");
    const { changeMemberVenue } = await import("@/merchant/actions/team");
    const { saveReviews, setVenueLive } = await import("@/merchant/actions/venue-settings");
    const { saveLoyaltyStep } = await import("@/merchant/actions/loyalty");
    const { cardAction, lookupCard } = await import("@/merchant/actions/counter");
    const { createPapupayApi } = await import("@/guest-api/api");
    const { liveGuestVenue } = await import("@/merchant/guest-catalog");
    const { openCardStore } = await import("./store");
    const { venueActivity } = await import("@/merchant/venue-activity");

    const tag = randomBytes(6).toString("hex");
    const address = (role: string) => `${role}-${tag}@example.test`;
    const organizationName = `Cafe ${tag}`;
    const admin = await db.user.create({
      data: { email: address("admin"), isPlatformAdmin: true },
    });
    await startSession(admin.id);
    expect(
      await createOrganization({ organizationName, ownerEmail: address("owner"), locale: "en" }),
    ).toEqual({ ok: true });
    const organization = await db.organization.findUniqueOrThrow({
      where: { slug: `cafe-${tag}` },
      include: { venues: true },
    });
    const venue = organization.venues[0];
    const accept = async (role: string) => {
      const token = invites.get(address(role));
      expect(token).toBeTruthy();
      const form = new FormData();
      form.set("token", token!);
      await expect(acceptInvitation(form)).rejects.toThrow("NEXT_REDIRECT");
      const context = await requireOrganization(organization.slug);
      expect(context.user.email).toBe(address(role));
      expect(context.role).toBe(role.toUpperCase());
      return context;
    };

    await accept("owner");
    const ownerCookies = new Map(cookies);
    const asOwner = () => {
      for (const [k, v] of ownerCookies) cookies.set(k, v);
    };
    expect(await createVenue(organization.id, { name: "North" })).toEqual({ ok: true });
    const other = await db.venue.findFirstOrThrow({
      where: { organizationId: organization.id, id: { not: venue.id } },
    });
    expect(other.status).toBe("DRAFT");
    expect(await liveGuestVenue(venue.slug)).toBeNull();
    expect(await saveReviews(venue.id, { reviewUrl: "https://g.page/r/abc/review" })).toEqual({
      ok: true,
    });
    const steps = [
      [
        "reward",
        { name: "Cafe Club", reward: "Free coffee", stampsRequired: "6", stampIcon: "coffee" },
      ],
      ["earning", { earnMethod: "PER_PURCHASE", amountPerStamp: "", requireReceipt: false }],
      ["limits", { maxPerTransaction: "", maxPerDay: "" }],
      ["expiry", { expiry: "never", expiryMonths: "" }],
      ["review", {}],
    ] as const;
    for (const [step, fields] of steps)
      expect(await saveLoyaltyStep(venue.id, step, fields)).toEqual({ ok: true });
    expect(await setVenueLive(venue.id, true)).toEqual({ ok: true });
    expect(await liveGuestVenue(other.slug)).toBeNull();
    for (const role of ["STAFF", "MANAGER"] as const)
      expect(
        await inviteMember(organization.id, {
          email: address(role.toLowerCase()),
          role,
          venueId: venue.id,
          locale: "en",
        }),
      ).toEqual({ ok: true });
    const staff = await accept("staff");
    expect(staff.organization.venues.map((v) => v.id)).toEqual([venue.id]);
    await expect(setVenueLive(venue.id, false)).rejects.toThrow("NEXT_REDIRECT");

    const api = createPapupayApi({
      env: {},
      catalog: liveGuestVenue,
      openStore: (live) => openCardStore(live.venueId),
    });
    const request = (path: string, method = "GET", cookie = "") =>
      api.handle(
        new Request(`http://papupay.test/api/v/${venue.slug}/${path}`, {
          method,
          headers: { cookie },
        }),
        { clientIP: "127.0.0.1" },
      );
    const joined = await request("loyalty/card?version=1", "POST");
    expect(joined.status).toBe(201);
    const cookie = joined.headers.get("set-cookie")!.split(";")[0];
    const { card } = await joined.json();
    expect(card.rules).toMatchObject({ version: 1, reward: { pl: "Free coffee" } });
    expect((await request("venue/review-click", "POST")).status).toBe(204);
    for (const presented of [card.checkout, card.code])
      expect(await lookupCard(venue.id, presented)).toMatchObject({
        ok: true,
        card: { code: card.code },
      });
    expect(await lookupCard(other.id, card.checkout)).toEqual({ ok: false, error: "forbidden" });
    let revision: string | null = null;
    for (let i = 1; i <= 6; i++) {
      const id = randomUUID();
      const last: string | null = revision;
      const stamp = (): ReturnType<typeof cardAction> =>
        cardAction(venue.id, card.checkout, id, { kind: "stamp" }, last);
      const stamped = await stamp();
      if (!stamped.ok) throw new Error(stamped.error);
      revision = stamped.card.history[0].id;
      expect(stamped).toMatchObject({
        ok: true,
        card: { balance: { visits: i, stampsEarned: i } },
      });
      if (i === 1)
        expect(await stamp()).toMatchObject({ ok: true, card: { balance: { visits: 1 } } });
    }
    const redeemed = await cardAction(
      venue.id,
      card.checkout,
      randomUUID(),
      { kind: "redeem" },
      revision,
    );
    expect(redeemed).toMatchObject({
      ok: true,
      card: { balance: { rewardsAvailable: 0, rewardsRedeemed: 1 } },
    });
    if (!redeemed.ok) throw new Error("Missing redemption");
    expect(
      await cardAction(
        venue.id,
        card.code,
        randomUUID(),
        { kind: "redeem" },
        redeemed.card.history[0].id,
      ),
    ).toEqual({
      ok: false,
      error: "reward_unavailable",
    });
    expect(await venueActivity(venue.id)).toEqual({
      returns: BigInt(0),
      redemptions: BigInt(1),
      clicks: BigInt(1),
    });
    const undo = () =>
      cardAction(
        venue.id,
        card.code,
        randomUUID(),
        {
          kind: "reverse",
          eventId: redeemed.card.history[0].id,
          reason: "Recorded by mistake",
        },
        redeemed.card.history[0].id,
      );
    expect(await undo()).toEqual({ ok: false, error: "forbidden" });
    const manager = await accept("manager");
    expect(manager.organization.venues.map((v) => v.id)).toEqual([venue.id]);
    expect(await setVenueLive(other.id, true)).toEqual({ ok: false, error: "forbidden" });
    await expect(
      inviteMember(organization.id, { role: "STAFF", email: address("new"), locale: "en" }),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(await undo()).toMatchObject({ ok: true, card: { balance: { rewardsAvailable: 1 } } });
    expect(await (await request("loyalty/card", "GET", cookie)).json()).toMatchObject({
      card: { rewardAvailable: true, stampsEarned: 6, visits: 6 },
    });
    expect(await venueActivity(venue.id)).toEqual({
      returns: BigInt(0),
      redemptions: BigInt(0),
      clicks: BigInt(1),
    });
    expect(await venueActivity(other.id)).toEqual({
      returns: BigInt(0),
      redemptions: BigInt(0),
      clicks: BigInt(0),
    });

    // A previous day's visit counts once even with many stamps on the later day.
    const stored = await db.loyaltyCard.findUniqueOrThrow({ where: { checkout: card.checkout } });
    await db.loyaltyCardEvent.create({
      data: {
        venueId: venue.id,
        cardId: stored.id,
        actionId: randomUUID(),
        kind: "STAMP",
        stamps: 1,
        actorRole: "STAFF",
        actorId: staff.user.id,
        createdAt: new Date(Date.now() - 172800000),
      },
    });
    expect((await venueActivity(venue.id)).returns).toBe(BigInt(1));
    asOwner();
    const membership = await db.membership.findFirstOrThrow({ where: { userId: staff.user.id } });
    expect(await changeMemberVenue(organization.id, membership.id, other.id)).toEqual({ ok: true });
    await startSession(staff.user.id);
    expect(await lookupCard(venue.id, card.checkout)).toEqual({ ok: false, error: "forbidden" });
    expect(await lookupCard(other.id, card.checkout)).toEqual({
      ok: false,
      error: "card_not_found",
    });
  }, 30000);
  it("returns staff to the right Counter after an email link or six-digit code", async () => {
    const { db } = await import("@/merchant/db");
    const { requestSignInLink, verifySignInCode, completeSignIn } =
      await import("@/merchant/actions/auth");
    const { requireCounterVenue } = await import("@/merchant/venues");
    const { getCurrentUser } = await import("@/merchant/auth/session");
    const tag = randomBytes(6).toString("hex");
    const email = `staff-${tag}@example.test`;
    const organization = await db.organization.create({
      data: { name: "Coffee", slug: `org-${tag}` },
    });
    const venue = await db.venue.create({
      data: { organizationId: organization.id, slug: `cafe-${tag}`, name: "Coffee" },
    });
    const staff = await db.user.create({
      data: {
        email,
        memberships: {
          create: { organizationId: organization.id, role: "STAFF", venueId: venue.id },
        },
      },
    });
    const counter = `/dashboard/${organization.slug}/${venue.slug}/counter`;
    const nextSuffix = `&next=${encodeURIComponent(counter)}`;
    const form = (data: Record<string, string>) => {
      const result = new FormData();
      for (const [name, value] of Object.entries(data)) result.set(name, value);
      return result;
    };
    const redirectsTo = (response: Promise<never>, path: string) =>
      expect(response).rejects.toMatchObject({ digest: expect.stringContaining(`;${path};`) });
    const request = async (next: string) => {
      cookies.clear();
      logins.clear();
      await redirectsTo(
        requestSignInLink(form({ email, next })),
        "/dashboard/login?sent=1" + (next === counter ? nextSuffix : ""),
      );
      const login = logins.get(email)!;
      expect(login.link.searchParams.get("next")).toBe(next === counter ? counter : null);
      return login;
    };
    const login = await request(counter);
    const code = form({ next: counter, code: login.code });
    await redirectsTo(verifySignInCode(code), counter);
    expect((await requireCounterVenue(organization.slug, venue.slug)).context.user.id).toBe(
      staff.id,
    );
    cookies.clear();
    await redirectsTo(verifySignInCode(code), "/dashboard/login?error=code-expired" + nextSuffix);
    const stale = form(Object.fromEntries(login.link.searchParams));
    await redirectsTo(completeSignIn(stale), "/dashboard/login?error=expired" + nextSuffix);
    expect(await getCurrentUser()).toBeNull();

    const fresh = await request(counter);
    cookies.clear(); // The mail link may open in a different browser.
    const linkForm = form(Object.fromEntries(fresh.link.searchParams));
    await redirectsTo(completeSignIn(linkForm), counter);
    expect((await requireCounterVenue(organization.slug, venue.slug)).context.user.id).toBe(
      staff.id,
    );
    cookies.clear();
    await redirectsTo(completeSignIn(linkForm), "/dashboard/login?error=expired" + nextSuffix);
    expect(await getCurrentUser()).toBeNull();

    const untrusted = await request("//example.test/dashboard/a/b/counter");
    const changed = form(Object.fromEntries(untrusted.link.searchParams));
    changed.set("next", "https://example.test/other");
    await redirectsTo(completeSignIn(changed), "/dashboard");
    expect((await getCurrentUser())?.id).toBe(staff.id);
  }, 30000);
});

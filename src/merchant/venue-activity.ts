import "server-only";
import { db } from "./db";

/**
 * All time, per venue. Count a return only on another local calendar day
 * with the same card. Extra items and retries at a single checkout must
 * never look like repeat visits. Reversed awards and redemptions don't count.
 */
export const venueActivity = async (venueId: string) => {
  const [totals] = await db.$queryRaw<
    {
      returns: bigint;
      redemptions: bigint;
      clicks: bigint;
    }[]
  >`
    WITH per_card AS (
      SELECT e.card_id,
        COUNT(DISTINCT (e.created_at AT TIME ZONE v.timezone)::date)
          FILTER (WHERE e.kind = 'STAMP') AS visit_days,
        COUNT(*) FILTER (WHERE e.kind = 'REDEEM') AS redemptions
      FROM loyalty_card_events e
      JOIN venues v ON v.id = e.venue_id
      WHERE e.venue_id = ${venueId}::uuid
        AND e.kind IN ('STAMP', 'REDEEM')
        AND NOT EXISTS (SELECT 1 FROM loyalty_card_events r WHERE r.reverses_id = e.id)
      GROUP BY e.card_id
    )
    SELECT COALESCE(SUM(GREATEST(visit_days - 1, 0)), 0)::bigint AS returns,
      COALESCE(SUM(redemptions), 0)::bigint AS redemptions,
      (SELECT COALESCE(SUM(clicks), 0)::bigint FROM loyalty_review_clicks
        WHERE venue_id = ${venueId}::uuid) AS clicks
    FROM per_card
  `;
  return totals;
};

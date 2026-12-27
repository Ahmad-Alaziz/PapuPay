import { counterPath } from "@/merchant/counter";
import manifest from "@/app/manifest";

export const GET = (request: Request) => {
  const start = counterPath(new URL(request.url).searchParams.get("start"));
  if (!start) return new Response(null, { status: 400 });
  return Response.json(
    {
      ...manifest(),
      id: start,
      name: "PapuPay Counter",
      short_name: "Counter",
      description: "Scan a PapuPay card, add stamps and give rewards.",
      scope: "/dashboard/",
      start_url: start,
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
};

import { handleClick } from "@/lib/donate/click";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleClick(request, "complete");
}

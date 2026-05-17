import { redirect } from "next/navigation"

export default function LegacyOutboundCallsRedirect() {
  redirect("/customer/outbound-calls")
}

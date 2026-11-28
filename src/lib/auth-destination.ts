export type ConsumerDestination =
  | "/consumer"
  | "/consumer/appliances"
  | "/consumer/breakdown"
  | "/consumer/savings"
  | "/consumer/history"
  | "/consumer/goals";

const consumerDestinations = new Set<string>([
  "/consumer",
  "/consumer/appliances",
  "/consumer/breakdown",
  "/consumer/savings",
  "/consumer/history",
  "/consumer/goals",
]);

export function safeConsumerDestination(value: unknown): ConsumerDestination {
  if (typeof value !== "string") return "/consumer";
  const path = value.split(/[?#]/, 1)[0] ?? "/consumer";
  return consumerDestinations.has(path) ? (path as ConsumerDestination) : "/consumer";
}

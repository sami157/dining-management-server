# Public meal summary email trigger with one attempt per user and date

The next-day meal summary endpoint is intentionally public and only targets active users who opted in with a custom delivery address, allowing an external caller to control delivery time without an application credential. A durable unique delivery attempt per user and target date prevents repeated calls from resending failed or uncertain messages; this limits duplicate mail at the cost of no same-day retry.

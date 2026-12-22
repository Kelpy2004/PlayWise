# Alert emails

PlayWise sends three kinds of alert: price alerts for a game, deal alerts, and tournament reminders. The settings are in [Environment and deployment](ENVIRONMENT.md), under Email and Jobs.

## When each alert is sent

| Alert | Sent when | Job |
|---|---|---|
| Price | the best price reaches your target, or falls below the last price seen | `priceAlertJob.js` |
| Deal | a new free game or a discount above your minimum shows up | `dealNotificationJob.js` |
| Tournament | an event for your game is about to start or has gone live | `tournamentNotificationJob.js` |

The jobs are in `backend/utils` and start with the API. They don't start if email isn't configured, and they skip a run while the database is down. A run that is still going when the next one is due makes the next one skip, so two runs never send the same email.

## How repeats are avoided

- A price alert remembers the last price it emailed about and doesn't send that price again.
- A deal alert only includes deals added since the last email.
- Tournament reminders are grouped, at most one email an hour for each subscription. Each event is logged when it's sent, so it isn't announced twice.

Every send is recorded in the `NotificationDelivery` table with its result. If an email fails, that address is left alone for an hour. The alert stays pending, so it goes out once email works again.

## Unsubscribing

Every alert email has a signed link to `/unsubscribe`. The page asks for confirmation before it changes anything, because some mail apps open links on their own. The token only works for that address and that kind of alert.

## Checking it

Admins can see subscribers and recent sends at `/admin/notifications`. The same data comes from the `/api/admin/notifications` routes, which need an admin token.

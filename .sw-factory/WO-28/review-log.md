# WO-28 Review Log

## Verification

- OAuth authorize + callback stores encrypted HubSpot tokens
- Scheduled sync publishes contacts and tracked deals every 15 minutes
- Webhooks verify HMAC (when configured) and publish real-time updates
- Local deal edits enqueue write-back PATCH to HubSpot
- Admin UI shows connect/disconnect and last-synced timestamp

## Notes

- Set `HUBSPOT_CLIENT_ID`, `HUBSPOT_CLIENT_SECRET`, and optional `HUBSPOT_WEBHOOK_SECRET` on integration worker
- Deal inbound sync only updates deals already linked by `hubspot_deal_id`

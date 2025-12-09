# Marketplace Revenue Flow
## Local Cloud in a Box

**Version:** 1.0  
**Date:** 2024

---

## Overview

The marketplace revenue flow handles payments for paid plugins, splits revenue between developers and the platform, and manages licenses for both online and offline scenarios.

---

## Revenue Split

- **Developer:** 80% of sale price
- **Marketplace:** 20% of sale price
- **Payment Processor:** ~3% (Stripe fees, deducted from marketplace share)

**Example:**
- Plugin price: $29.99
- Stripe fee (3%): $0.90
- Net revenue: $29.09
- Developer (80%): $23.27
- Marketplace (20% - fees): $5.82

---

## Payment Flows

### Online Payment (Stripe)

```
User → Selects Paid Plugin
  ↓
Marketplace → Creates Stripe Checkout Session
  ↓
User → Completes Payment on Stripe
  ↓
Stripe → Webhook to Marketplace
  ↓
Marketplace → Generate License
  ↓
Marketplace → Notify Developer
  ↓
Marketplace → Payout to Developer (monthly)
```

### Offline Payment (Enterprise)

```
Enterprise → Requests Plugin License
  ↓
Sales Team → Generates Invoice
  ↓
Enterprise → Pays via PO/Wire
  ↓
Admin → Manually Creates License
  ↓
Enterprise → Downloads Plugin with License File
```

---

## License Generation

### License Format

```json
{
  "pluginId": "com.example.storage-optimizer",
  "version": "1.0.0",
  "licenseType": "paid",
  "purchasedAt": "2024-01-15T00:00:00Z",
  "expiresAt": null,
  "userId": "user-123",
  "trialEndsAt": "2024-01-22T00:00:00Z",
  "signature": "base64-rsa-signature"
}
```

### License Validation

1. Runtime checks license file on plugin load
2. Verifies signature against marketplace public key
3. Checks expiration (if applicable)
4. Validates user ID matches
5. Allows/denies plugin execution

---

## Developer Payouts

### Payout Schedule

- **Monthly:** Payouts processed on 1st of each month
- **Minimum:** $50 minimum payout threshold
- **Method:** Bank transfer or PayPal

### Payout Calculation

```
Total Sales (Month) = Sum of all plugin sales
Platform Fee (20%) = Total Sales × 0.20
Stripe Fees = Total Sales × 0.03
Developer Payout = Total Sales - Platform Fee - Stripe Fees
```

### Payout Report

```json
{
  "period": {
    "start": "2024-01-01",
    "end": "2024-01-31"
  },
  "sales": [
    {
      "pluginId": "com.example.plugin",
      "sales": 10,
      "revenue": 299.90,
      "developerShare": 239.92
    }
  ],
  "totalRevenue": 299.90,
  "platformFee": 59.98,
  "stripeFees": 8.99,
  "developerPayout": 230.93
}
```

---

## Subscription Model

For subscription-based plugins:

- **Recurring Billing:** Handled by Stripe Subscriptions
- **Revenue Split:** Same 80/20 split on each payment
- **Cancellation:** Developer notified, license revoked on non-payment

---

## Trial Periods

### Free Trial Flow

1. User installs plugin with trial
2. License includes `trialEndsAt` date
3. Runtime allows plugin execution until trial ends
4. User can purchase before trial ends
5. After trial: Plugin disabled until purchase

### Trial Conversion

- Track trial → paid conversion rate
- Send reminder emails before trial ends
- Offer discount for early conversion

---

## Accounting & Reporting

### Developer Dashboard

- Real-time sales analytics
- Revenue breakdown
- Payout history
- Tax documents (1099 for US developers)

### Platform Analytics

- Total marketplace GMV
- Platform revenue (20% cut)
- Top-selling plugins
- Conversion rates
- Churn analysis

---

## Refunds & Disputes

### Refund Policy

- **30-day money-back guarantee** for paid plugins
- Refunds processed within 5 business days
- Developer share deducted from next payout

### Dispute Resolution

- User submits dispute
- Marketplace reviews case
- Decision: Full refund, partial refund, or deny
- Developer notified of decision

---

## Tax Handling

### Sales Tax

- Collected based on user location
- Remitted to appropriate tax authorities
- Handled by Stripe Tax (if enabled)

### Developer Taxes

- Developers responsible for their own tax obligations
- Marketplace provides 1099 forms (US) or equivalent
- International developers handle own tax compliance

---

## Integration Points

### Stripe Integration

- Checkout Sessions for one-time payments
- Subscriptions for recurring payments
- Webhooks for payment events
- Customer portal for subscription management

### License Server

- Generates licenses on payment
- Validates licenses on plugin load
- Revokes licenses on refund/cancellation
- Tracks license usage

---

## Security

### Payment Security

- All payments processed by Stripe (PCI compliant)
- No credit card data stored locally
- Encrypted license files
- Signed license validation

### Fraud Prevention

- Rate limiting on purchases
- IP-based fraud detection
- Unusual purchase pattern alerts
- Manual review for large purchases

---

## Metrics & KPIs

### Revenue Metrics

- **GMV (Gross Merchandise Value):** Total sales volume
- **Platform Revenue:** 20% of GMV
- **Developer Payouts:** 80% of GMV (minus fees)
- **Average Transaction Value:** GMV / Transactions

### Conversion Metrics

- **Trial → Paid:** % of trials converting
- **Free → Paid:** % of free users upgrading
- **Cart Abandonment:** % starting but not completing purchase

### Developer Metrics

- **Active Developers:** Developers with sales in last 30 days
- **Average Revenue per Developer:** Total revenue / Active developers
- **Top Plugins:** Highest revenue generators

---

**Document Owner:** Business Operations  
**Last Updated:** 2024


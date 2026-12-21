# Unspend (formerly SubSense) — Compliance & Certification Review (India)

_Researched 2026-12-11. Not legal advice: get a fintech/privacy lawyer to confirm before launch._

## TL;DR

| # | Area | Blocks launch? | What it means for us |
|---|------|----------------|----------------------|
| 1 | **RBI Account Aggregator (Setu AA)** | **Yes, for direct bank linking** | Only RBI/SEBI/IRDAI/PFRDA-regulated entities can be FIUs. An unlicensed startup **cannot** pull bank data via AA. |
| 2 | **DPDP Act 2023 + DPDP Rules 2025** | No, but mandatory | We are a Data Fiduciary. Consent notices, breach reporting, deletion, logs. Phased deadlines run to ~May 2027. |
| 3 | **CERT-In Directions (2022)** | No, but mandatory | Report cyber incidents to CERT-In within 6 hours; keep ICT logs for 180 days, stored in India. |
| 4 | **Google OAuth verification / CASA** | Yes, for Gmail inbox scanning | Restricted scopes (Gmail read) need an annual third-party security assessment (~$500–$4,500, 2–6 weeks). Unverified apps are capped at 100 users. |
| 5 | **Card data (RBI tokenisation / PCI DSS)** | Only if we store card numbers | Don't. Mask/discard PANs at upload so we stay out of PCI scope. |
| 6 | **Our own billing (RBI e-mandate)** | No | Use Razorpay/Cashfree Subscriptions; they handle AFA and pre-debit notifications. |
| 7 | **GST** | No | Register once turnover passes ₹20 lakh (or earlier if selling inter-state or to keep B2B input credit simple). Issue GST invoices. |
| 8 | **SOC 2 / ISO 27001** | No (commercial, not legal) | Mid-size customers will ask for it after ~20–50 customers. Plan it for Year 2. |

**Bottom line:** nothing legally stops us building this. The **one real blocker** is that the plan to reuse FinPilot's Setu AA integration does not work for an unlicensed company. v1 therefore uses **statement upload + invoice email forwarding**. AA comes later through a regulated partner.

---

## 1. RBI Account Aggregator — the big one

- Under the RBI NBFC-AA framework, a **Financial Information User (FIU)** must be "registered with and regulated by" a financial-sector regulator (RBI, SEBI, IRDAI, PFRDA).
- Setu's FIU onboarding starts with **submitting the FIU's licence**. Sahamati checks eligibility, then ReBIT technical certification is done (Setu uses Aujas, a Sahamati-empanelled certifier) before you are listed on the Central Registry.
- Since an Oct 2023 RBI notice, a regulated entity that joins as an FIU may also have to join as an **FIP**.
- Sahamati was recognised as the AA Self-Regulatory Organisation on 5 June 2026, so oversight is getting **tighter**, not looser.

**Options**
1. **Skip AA in v1** (chosen): users upload CSV/PDF statements. This is user-provided data, so no RBI licence is needed.
2. **Partner with a regulated entity** (an NBFC, or a SEBI-registered RIA/broker) that acts as FIU of record while we build the product layer. This needs a contract, purpose limitation, and a consent screen naming them.
3. **Get our own licence.** Not realistic: becoming an AA needs ₹2 crore net owned funds, and an NBFC licence is far too much for a SaaS-spend tool.

> Don't reuse FinPilot's Setu sandbox flow in production. The sandbox works without a licence, but go-live does not. Check whether this also affects FinPilot itself.

## 2. DPDP Act 2023 + DPDP Rules 2025

- The Rules were notified in **Nov 2025** with an **18-month phased rollout** (main obligations by ~May 2027). Consent Manager rules started **13 Nov 2026**. The government has floated shortening the timeline.
- We are a **Data Fiduciary** for the founder's or admin's own data, and possibly a **Data Processor** for employee data (names and emails from Google Workspace) that the customer controls.

**Build it in from day 1:**
- [ ] Clear, itemised consent notice (what data, what for, how to withdraw), in English and Hindi at minimum
- [ ] Purpose limitation: statement data used **only** for subscription detection
- [ ] Data minimisation: the current API processes statements **in memory and never stores them** (`server/index.js`)
- [ ] Erasure on account deletion or when the purpose ends; automated retention jobs
- [ ] Breach notification to the Data Protection Board and affected users (Inc42 reports a 48-hour window for full details)
- [ ] Reasonable security safeguards (Rule 6): encryption at rest and in transit, access control, logging, backups
- [ ] Customer DPA (Data Processing Agreement) template for B2B customers
- [ ] Grievance officer contact published on the site

## 3. CERT-In Cyber Security Directions (Apr 2022)

These apply to every service provider in India, startups included.
- [ ] Report listed cyber incidents to CERT-In **within 6 hours** of noticing them
- [ ] Keep ICT system logs for **180 days**, within Indian jurisdiction
- [ ] Sync clocks to NTP (NIC/NPL)
- [ ] Name a point of contact for CERT-In

→ Host in an **Indian region** (AWS `ap-south-1` Mumbai, GCP `asia-south1`) to make this and DPDP simpler.

## 4. Google / Microsoft app verification

| Integration | Scope type | Requirement |
|-------------|-----------|-------------|
| Gmail read (find invoice emails) | **Restricted** | OAuth verification + annual **CASA** security assessment ($500–$4,500, 2–6 weeks). Unverified apps are capped at 100 users. |
| Google Workspace Admin SDK (login activity, seat usage) | Likely **sensitive** (confirm in the Admin SDK docs) | Brand verification + scope justification, no CASA. Admin-installed through Marketplace for domain-wide access. |
| Microsoft 365 Graph (sign-in logs) | Admin consent | Microsoft Publisher Verification (needs an MPN ID). |

**v1 workaround:** a **forward-to address** (`invoices@<company>.unspend.in`) instead of reading Gmail. That needs no restricted scope and no CASA. Add Admin SDK usage data in v2.

## 5. Card data

- Indian statements often show masked PANs, but CSV exports can contain full numbers.
- [ ] Strip anything that looks like a 12–19 digit PAN on upload, before processing
- [ ] Never store card numbers or CVV. Then PCI DSS doesn't apply and RBI tokenisation rules don't matter to us.

## 6. Charging our customers

- Recurring card/UPI billing in India falls under the **RBI e-mandate framework** (AFA for the first charge, pre-debit notification, AFA needed above ₹15,000).
- Use **Razorpay Subscriptions / Cashfree / Stripe India**; the gateway handles this. Don't build our own recurring billing.

## 7. Business registrations

- [ ] Private Limited Company (needed for B2B contracts and fundraising), DPIIT Startup India recognition (tax benefits)
- [ ] GST registration (₹20L threshold for services; often needed earlier for B2B buyers)
- [ ] Shops & Establishments registration (state-level)
- [ ] Trademark search/filing for the final product name ("Unspend" is the chosen name, not yet searched or cleared; "SubSense" was the working name)

## 8. Product-design guardrails from the above

1. **Never log into vendors on the customer's behalf** or store their SaaS passwords to "auto-cancel". Use deep links to each vendor's cancel page instead.
2. **Don't present savings as financial advice.** Frame them as spend analytics.
3. **Indian hosting region, encryption at rest, 180-day log retention**: decide once and apply everywhere.
4. Keep a written **data map** (what we collect, where it lives, retention). It's the basis for DPDP, SOC 2 and customer security questionnaires.

## Sources

- [Dept. of Financial Services — Account Aggregator Framework](https://financialservices.gov.in/account-aggregator-framework)
- [Setu — FIU onboarding and go-live](https://docs.setu.co/data/account-aggregator/licenses-and-go-live/go-live)
- [Setu — Licences for fintechs to go live on AA](https://blog.setu.co/licences-for-fintechs-to-go-live-on-account-aggregator)
- [Setu — Licenses](https://docs.setu.co/data/account-aggregator/licenses-and-go-live/licenses)
- [AA integration in 2026: a builder's guide](https://ecorpit.com/account-aggregator-integration-fintech-builders-2026/)
- [eChai — What is the AA framework and how can my product use it](https://echai.ventures/startingup/sector-fintech/what-is-the-account-aggregator-framework-and-how-can-my-product-use-it)
- [PIB — DPDP Rules 2025](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf)
- [YourStory — DPDP Rules rollout over 18 months](https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months)
- [Bar & Bench — MeitY notifies final DPDP Rules](https://www.barandbench.com/amp/story/law-firms/view-point/meity-notifies-final-digital-personal-data-protection-rules-2025)
- [Business Today — DPDP Rules notified](https://www.businesstoday.in/tech-today/news/story/final-dpdp-rules-2025-notified-global-tech-platforms-to-face-stricter-obligations-higher-penalties-502827-2025-11-19)
- [Inc42 — Will DPDP compliance costs crush startups?](https://inc42.com/?p=539067)
- [Google — Restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
- [Google — Security Assessment (CASA)](https://support.google.com/cloud/answer/13465431)
- CERT-In Directions under Sec 70B(6) IT Act, 28 Apr 2022 (cert-in.org.in)

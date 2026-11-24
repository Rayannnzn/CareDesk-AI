# Product Requirements Document (PRD)
# AI Receptionist & Business CRM Platform

**Version:** 2.0  
**Status:** MVP Definition  
**Product Type:** Multi-tenant SaaS. Each business has its own accounts and data.  
**Target Market:** Any small or large business that takes customer calls, for example furniture stores, clinics, medical spas, and law offices.  
**Target Country:** United States only  
**Primary AI Provider:** Retell AI  
**Document Purpose:** Define the scope, requirements, workflows, and technical expectations for the MVP.

**Changed in 2.0:** The product is no longer for clinics only, and businesses now log in themselves. SMS, email, and emailed reports are in scope. Invoices and payment are in scope as the last phase.

---

# 1. Product Overview

## 1.1 Product Vision

Build a multi-tenant CRM in which an AI receptionist answers each business's phone line and turns every call into a record the business can act on.

How it works:

1. A Retell AI agent is deployed on the business's phone number.
2. The agent answers calls, captures leads, answers questions, and books appointments where the business takes them.
3. Everything that happens on the call is written to the CRM: the customer, the lead, the call record, and any appointment or follow-up task.
4. The platform sends the customer SMS and email messages, such as confirmations.
5. In the last phase, the agent sends the customer an invoice by SMS and email, and confirms the booking once the payment is verified.
6. The business logs in to see and manage all of this, and receives reports by email.

## 1.2 Problem Statement

Businesses lose customers because:

- Calls go unanswered during busy hours and after closing.
- Staff cannot handle several calls at once.
- Booking and follow-up depend on manual work.
- Missed calls are not consistently followed up.
- Customer and lead information is scattered across tools.
- Collecting a deposit or payment takes a separate conversation.
- Owners have no clear view of call volume and outcomes.

## 1.3 Product Goals

- Answer every inbound call with an AI agent on the business's own number.
- Capture each caller as a customer and, where relevant, a lead.
- Book, cancel, and reschedule appointments for businesses that take them.
- Keep the call history, transcript, recording, and summary for every call.
- Give each business its own login, CRM, and settings.
- Message customers by SMS and email.
- Email reports to the addresses the business chooses.
- Send invoices and confirm bookings after verified payment (last phase).
- Hand the caller to a person whenever the AI cannot complete a request.
- Keep each business's data separate from every other business's.

## 1.4 MVP Success Metrics

- Number of calls handled by the AI.
- Percentage of calls missed.
- Number of leads captured.
- Number of appointments booked.
- Missed-call recovery rate.
- Share of calls that end with a booking.
- Human handoff frequency.
- Call completion and failure rates.
- Invoices sent and invoices paid (last phase).

A **missed call** is an inbound call where the caller hung up before their request was handled (abandoned), or the call failed for a technical reason. The AI answers almost every call, so a call is not missed simply because no person picked up. The **missed-call recovery rate** is the share of missed calls where the caller was later reached.

---

# 2. Users and Roles

## 2.1 Business Owner

Logs in to their own business's account.

- Sees calls, customers, leads, appointments, tasks, and the dashboard.
- Configures the business: details, hours, services, booking rules, and what the AI should know.
- Adds and removes staff accounts.
- Chooses who receives reports and how often.

## 2.2 Business Staff

Logs in to their own business's account.

- Works with calls, customers, leads, appointments, and tasks.
- Handles follow-ups and takes over when the AI hands a caller to a person.
- Cannot change business settings or manage accounts.

## 2.3 Platform Administrator

A member of the platform's own team.

- Creates each business and its first owner account.
- Deploys the Retell AI agent on the business's phone number.
- Connects the business's calendar, messaging, and payment accounts.
- Can open any business's account to support it.
- Troubleshoots integration problems.

**Important:** There is no public sign-up in the MVP. The platform team creates each business and gives the owner their login.

---

# 3. MVP Scope and Phases

## 3.1 Modules

1. Authentication and Tenant Management
2. Business Configuration and Staff Management
3. Retell AI Voice Integration
4. Call Management and Conversation Intelligence
5. CRM: Customer and Lead Management
6. Appointment Management (optional per business)
7. Tasks and Follow-ups
8. Messaging: SMS and Email
9. Dashboard, Analytics, and Emailed Reports
10. Human Handoff and Staff Control
11. Invoices and Payments

The platform uses fixed backend workflows, not a configurable workflow builder.

## 3.2 Phases

| Phase | What it delivers | Modules |
|---|---|---|
| 1. Core | The AI answers calls and the CRM records them: customers, leads, calls, appointments, tasks, dashboard, handoff. Built, for a single internal team and clinics only. | 3, 4, 5, 6, 7, 10 |
| 2. Any business, with its own logins | Business accounts and roles, per-business settings, features switched on per business, and data separation enforced in the database. | 1, 2 |
| 3. Messaging and reports | SMS and email to customers, and scheduled reports emailed to the business. | 8, 9 |
| 4. Invoices and payments | The agent sends an invoice by SMS and email. The booking is confirmed after the payment is verified. | 11 |

---

# 4. Functional Requirements

# 4.1 Authentication and Tenant Management

## Objective

Give each business secure logins, and keep each business's data separate.

### Features

**Authentication**
- Login and logout.
- Secure password handling.
- Password reset.
- Session management.
- Protected dashboard routes.

**Tenant Management**
- Each business is an independent tenant.
- Every business has its own users, customers, leads, calls, appointments, tasks, messages, and invoices.
- Every tenant-owned record carries a business ID.
- A business user belongs to exactly one business in the MVP.

**Roles and Permissions**

| Role | Permissions |
|---|---|
| Platform Admin | Manage all businesses, their configuration, and their accounts |
| Business Owner | Full access to their own business, including settings and staff accounts |
| Business Staff | Calls, customers, leads, appointments, and tasks of their own business |

### Requirements

- A business user can only ever reach their own business's data.
- Separation is enforced on the backend and in the database, not only in the interface.
- Every tenant-specific request checks who is asking and which business they belong to.
- Platform administrators have a separate permission boundary, and their access to a business's data is logged.

### Acceptance Criteria

- A user of Business A cannot read or change anything belonging to Business B, including by guessing record IDs.
- An owner can add, deactivate, and reset the password of staff in their own business only.
- A deactivated account is logged out and cannot log in.

---

# 4.2 Business Configuration and Staff Management

## Objective

Let each business describe itself once, so the AI agent and the CRM behave correctly for that business.

### Business Configuration

- Business name.
- Industry.
- Address and contact information.
- Time zone.
- Business hours and working days.
- Services or offerings, each with a name. A service that can be booked has a duration. A service that can be invoiced has a price.
- Booking rules: slot length, minimum notice, how far ahead, cancellation notice.
- What the AI should know: facts, policies, and instructions specific to the business.
- Transfer number and fallback number for handing a caller to a person.
- Urgent-call script and number (see 4.10). Required for healthcare businesses.
- Report recipients and report schedule.

### Features Per Business

Not every business needs every feature. Each of these is switched on or off per business:

- Appointments.
- Invoices and payments.
- Healthcare rules (see section 7, Privacy and Compliance).

### AI Configuration

Managed by the platform administrator.

- Retell agent ID.
- Retell phone number. The business keeps its own number and forwards calls to this one.
- Voice settings.

Every business uses the same general agent script. The business's name, hours, services, rules, and instructions are filled in from its settings on each call.

### Calendar Configuration

For businesses with appointments switched on.

- Google Calendar connection.
- Calendar identifier (one calendar per business in the MVP).
- Calendar credentials or authorization reference.

### Staff Management

- Create staff accounts.
- Assign roles.
- Activate or deactivate accounts.
- Assign follow-up responsibilities.

### Acceptance Criteria

- Platform administrators can create and configure a business.
- Owners can change their own business's settings and manage their staff.
- Each business has an independent configuration.
- The AI agent uses the configuration of the business whose number was called.

---

# 4.3 Retell AI Voice Integration

## Objective

Deploy a Retell AI agent on each business's phone number and connect it to that business's CRM.

Retell AI provides the voice infrastructure. The custom backend holds the business logic.

### Inbound Calling

When a customer calls the business:

1. Retell receives the call on the business's number.
2. The business's AI agent answers and states that the call is recorded.
3. The AI identifies what the caller wants.
4. The AI collects the details it needs. When a message or invoice will be emailed, it takes the email address, spells it back letter by letter, and uses it once the caller agrees.
5. The AI calls backend tools when it needs to look something up or make a change.
6. The backend performs the operation and reports the result.
7. The call ends or is transferred to a person.
8. The call is saved to the CRM.

### Outbound Calling

Outbound AI calls are not part of the MVP (see section 8). They require a review of US automated-calling rules (TCPA) first. Staff follow up on missed calls and open leads through tasks (section 4.7).

### Retell Custom Tools

- Search Customer.
- Create Customer.
- Create Lead.
- Update Lead.
- Check Appointment Availability.
- Book Appointment.
- Cancel Appointment.
- Reschedule Appointment.
- Request Follow-up.
- Transfer Call to Human.
- Send Invoice (phase 4).
- Check Payment Status (phase 4).

### Voice Workflow Safeguards

- Validate tool inputs on the backend.
- Never trust AI-generated parameters without validation.
- Work out the business from the number or agent that received the call, never from a value the AI supplies.
- Prevent duplicate customer, appointment, and invoice records when a tool call is repeated.
- Confirm important actions verbally before execution.
- Handle tool failures gracefully, with a fallback response.
- Never claim an appointment is booked until the backend confirms it.
- Never treat a payment as made because the caller says so. Only the payment provider's confirmation counts.
- Never take card details on the call. Payment happens on the provider's own page.
- Do not give professional advice the business has not supplied: medical, legal, or financial. Follow the urgent-call script in section 4.10.

### Acceptance Criteria

- An inbound call is answered by the agent of the business that was called.
- Retell tools reach the backend, and only with a valid signature.
- Tool failures do not leave inconsistent records.
- Every call event is recorded against the correct business.

---

# 4.4 Call Management and Conversation Intelligence

## Objective

Give each business one place to review every call the AI handled.

### Call Management

Every call has:

- Call ID.
- Business ID.
- Customer ID, when identified.
- Caller phone number.
- Call direction.
- Start time, end time, and duration.
- Call status.
- Call outcome.
- Retell call ID.

### Conversation Intelligence

Store and display:

- Call recording.
- Transcript.
- AI-generated summary.
- Call outcome.
- Details the AI extracted, such as the customer's name and what they wanted.
- Transfer information.

### Call Statuses

- Initiated.
- Ringing.
- In Progress.
- Completed.
- Failed.
- Abandoned.
- Transferred.

### Call Outcomes

- Lead Captured.
- Appointment Booked.
- Appointment Rescheduled.
- Appointment Cancelled.
- Inquiry Resolved.
- Human Handoff Required.
- Follow-up Required.
- Invoice Sent (phase 4).

### Dashboard Interface

- Search by phone number or customer.
- Filter by date and by call status.
- View call details.
- Play recordings.
- Read transcripts and summaries.

### Acceptance Criteria

- All completed and failed calls are recorded.
- Webhook events update the correct call record, and a repeated event changes nothing.
- Recordings and transcripts are visible only to that business's users and to platform administrators.
- Calls are linked to a customer whenever the caller can be identified.

---

# 4.5 CRM: Customer and Lead Management

## Objective

Keep each business's existing and potential customers in one place.

### Customer Records

- Customer ID.
- First name and last name.
- Phone number.
- Email.
- Notes.
- Creation date.
- Last interaction date.

### Lead Records

- Lead ID.
- Customer.
- Source: Inbound Call or Manual Entry.
- What the lead is interested in.
- Lead status.
- Assigned staff member.
- Notes.
- Creation date and last contact date.

### Lead Statuses

- New.
- Contacted.
- Qualified.
- Appointment Booked.
- Converted.
- Lost.

### Customer Profile

- Basic information.
- Call history.
- Appointments.
- Leads.
- Messages sent.
- Invoices (phase 4).
- Internal notes.
- Follow-up tasks.

### Acceptance Criteria

- The AI can create customer and lead records during a call.
- A returning caller is recognised by phone number.
- Duplicate records are prevented.
- Staff can create and update records by hand.
- All CRM data is separated by business.

---

# 4.6 Appointment Management

For businesses with appointments switched on.

## Objective

Let the AI and the business's staff book and manage appointments.

### Appointment Booking

1. Identify the requested service.
2. Collect the customer's details.
3. Check available slots.
4. Offer the available options.
5. Confirm the customer's choice.
6. Create the appointment through the backend.
7. Confirm the booking only after the backend reports success.

### Appointment Cancellation

- Identify the appointment.
- Verify the caller's identity before revealing or changing anything.
- Apply the business's cancellation rules.
- Cancel the appointment and update the calendar.
- Confirm the cancellation.

### Appointment Rescheduling

- Find the existing appointment.
- Check new availability.
- Confirm the new time with the customer.
- Update the appointment and the calendar.
- Confirm the change.

### Appointment Statuses

- Pending.
- Pending Payment (phase 4).
- Confirmed.
- Cancelled.
- Rescheduled.
- Completed.
- No Show.

### Calendar Integration

The first calendar provider is Google Calendar. The architecture keeps an integration abstraction so other providers can be added later.

- The platform is the source of truth for appointments.
- The platform writes every appointment it creates, changes, or cancels to the business's Google Calendar.
- The platform reads busy times from that calendar when checking availability.
- If someone moves or deletes a platform-created event in Google Calendar, the platform picks up the change within a few minutes and updates the appointment.

### Appointment Data

- Appointment ID.
- Business ID.
- Customer ID.
- Service.
- Assigned staff member, if applicable.
- Start time and end time.
- Status.
- External calendar event ID.

### Acceptance Criteria

- The AI can check availability.
- Appointments cannot be double-booked.
- Appointment length comes from the selected service's duration.
- Appointments created, changed, or cancelled in the platform appear in the business's calendar.
- Busy times in the business's calendar are not offered as available slots.
- Changes made in Google Calendar to platform-created events are reflected in the platform.
- A failed calendar operation never produces a false booking confirmation.
- The customer receives a confirmation after a booking, cancellation, or reschedule (section 4.8).

---

# 4.7 Tasks and Follow-ups

## Objective

Give the business's staff a list of what needs a person's attention.

### Features

- Create tasks.
- Assign tasks to staff.
- Set due dates.
- Add descriptions.
- Update task status.
- Link tasks to customers or leads.

### Task Statuses

- Pending.
- In Progress.
- Completed.
- Cancelled.

### Automatic Task Triggers

- Missed calls.
- Unresolved customer inquiries.
- Leads that need human contact.
- Failed booking attempts.
- AI escalation requests.
- A message or invoice that could not be delivered.

### Acceptance Criteria

- Staff can create and manage tasks.
- Automatically created tasks are linked to the relevant customer or lead.
- Staff can see which tasks are overdue.

---

# 4.8 Messaging: SMS and Email

## Objective

Keep the customer informed in writing after a call.

### Messages Sent

| Message | Channel | Phase |
|---|---|---|
| Appointment booked, cancelled, or rescheduled | SMS, and email when the customer gave an address | 3 |
| Invoice with a payment link | SMS and email | 4 |
| Payment received | SMS and email | 4 |
| Scheduled report to the business (section 4.9) | Email | 3 |

### Requirements

- The backend sends each message after the related change is saved. Sending is not left to the AI.
- A failed message never undoes the appointment or invoice. It is retried, and after repeated failure it becomes a task.
- Every message is recorded: recipient, channel, type, time, and delivery status where the provider reports it.
- The customer is told on the call that a text or email will follow.
- A customer who opts out of texts or emails is not sent more.
- For healthcare businesses, a message contains only the business name, date, and time. It contains no health details.
- US carriers require business SMS senders to be registered (A2P 10DLC). Registration is part of onboarding each business.
- Emails are sent from the platform's own domain and show the business's name.
- SMS and email providers sit behind an internal abstraction, so a provider can be replaced.

### Acceptance Criteria

- A customer receives a confirmation after a successful booking, cancellation, or reschedule.
- A message that cannot be delivered is visible to the business as a task.
- Messages sent to a customer appear on that customer's profile.

---

# 4.9 Dashboard, Analytics, and Emailed Reports

## Objective

Show each business how its phone line is performing, on screen and by email.

### Dashboard Metrics

**Call Metrics**
- Total Calls.
- Completed Calls.
- Abandoned Calls.
- Failed Calls.
- Missed Calls (abandoned plus failed, as defined in section 1.4).

**CRM Metrics**
- Total Leads.
- New Leads.
- Converted Leads.

**Appointment Metrics**
- Total Appointments.
- Confirmed Appointments.
- Cancelled Appointments.
- Upcoming Appointments.

**Invoice Metrics (phase 4)**
- Invoices Sent.
- Invoices Paid.
- Amount Collected, as reported by the payment provider.

### Dashboard Sections

- Key figures.
- Recent calls.
- Recent leads.
- Upcoming appointments.
- Pending follow-up tasks.

### Reports

- A report covers one business and one period.
- It contains that business's call, lead, and appointment figures and its open follow-ups.
- The business sets the recipients and the schedule (daily, weekly, or monthly) in its settings.
- The platform emails the report on that schedule.
- A report can also be opened on screen, printed, and downloaded as a spreadsheet file.
- A report never contains another business's data.

### Requirements

- A business user sees only their own business's figures.
- A platform administrator can view any one business at a time.
- Figures come from real records. Amounts collected come only from the payment provider.
- Date filters support basic reporting.

---

# 4.10 Human Handoff and Staff Control

## Objective

Hand the caller to a person whenever the AI cannot safely or successfully finish the request.

### Handoff Scenarios

- The caller asks for a person.
- The AI cannot resolve the inquiry.
- Booking fails repeatedly.
- The caller has a complaint or a complex request.
- A backend integration fails.
- A payment or booking state is unclear.
- The caller describes an emergency or an urgent matter.

### Features

- Transfer calls to the business's configured number.
- Fallback number when the first transfer fails.
- Record every handoff and its reason.
- Create a follow-up task when a transfer does not connect.
- Track transfer outcomes where the voice provider reports them.

### Urgent Calls

Each business can set a fixed script for urgent calls, and a number to transfer them to.

- The AI reads the script word for word. It does not improvise.
- The AI gives no professional advice.
- For healthcare businesses the script is required and tells urgent callers to hang up and call 911.
- If the transfer fails or the business is closed, the AI repeats the script and the backend creates an urgent task.

### Acceptance Criteria

- The AI can transfer a call to the business.
- A failed transfer has a defined fallback.
- Handoffs are recorded.
- The caller is never told a transfer succeeded when it did not.
- Urgent calls follow the business's fixed script.

---

# 4.11 Invoices and Payments

Last phase. For businesses with invoices switched on.

## Objective

Let the AI agent send the customer an invoice during or after the call, and confirm the booking once the payment is verified.

### Flow

1. The AI collects the customer's phone number and email address on the call, and spells the email address back to confirm it.
2. The backend creates the invoice for the full price of the service, as the business has set it. The AI does not choose the amount.
3. The backend sends the invoice, with a payment link, by SMS and email.
4. The customer pays on the payment provider's own page.
5. The payment provider notifies the backend. The backend verifies the notice and marks the invoice paid.
6. The related booking moves from Pending Payment to Confirmed, and the customer is told by SMS and email.
7. If the customer says on a call that they have paid, the AI checks the payment status with the backend. It confirms the booking only if the backend reports the invoice as paid.

### How Stripe Is Connected

The platform uses Stripe Connect.

1. The platform has one Stripe account, with Connect switched on. It exists so businesses can connect to it. It does not issue invoices or hold any business's money.
2. Each business connects its own Stripe account from its settings.
3. On a call, the AI agent calls the platform's backend. The backend asks Stripe to create the invoice on that business's Stripe account.
4. The invoice carries the business's name, and the payment goes to the business's own Stripe balance.
5. Stripe notifies the backend when the invoice is paid. One notification feed covers every connected business.

The voice provider never talks to Stripe and never holds Stripe keys.

The alternative, where each business pastes its own Stripe key into its settings, needs no platform Stripe account. It is not planned, because the platform would then store every business's secret key and need a separate notification setup for each one.

### Requirements

- The payment provider is Stripe, connected through Stripe Connect.
- Each business receives its customers' payments in its own payment account. The platform does not hold a business's money.
- An invoice has: customer, amount, currency, line items, due date, status, and the provider's reference.
- Invoice statuses: Draft, Sent, Paid, Overdue, Void.
- Payment status changes only on verified provider data, never on the word of the caller or the AI.
- Provider notifications are verified, processed once, and safe to receive twice.
- A booking waiting for payment holds its slot for a set time, then is released.
- Card details never pass through the call or the platform.
- Refunds are handled by the business in its payment account. They are out of scope for the MVP.

### Acceptance Criteria

- An invoice sent on a call reaches the customer by SMS and email.
- A paid invoice is marked paid only after the provider confirms it.
- A repeated provider notification does not create a second payment or confirm a booking twice.
- A caller who claims to have paid, but has not, is not told their booking is confirmed.
- An unpaid booking releases its slot when the hold expires.

---

# 5. Core Backend Workflows

## Workflow A: Inbound Call and Lead Capture

1. A customer calls the business's number.
2. The business's AI agent answers.
3. The AI identifies what the caller wants.
4. The backend searches for an existing customer.
5. If there is none, the backend creates one when enough information is available.
6. The backend creates or updates a lead when the caller is a potential customer.
7. The call details are saved.
8. The transcript and summary are stored.
9. The dashboard figures update.

## Workflow B: Appointment Booking

1. The customer asks for an appointment.
2. The AI collects the details.
3. The backend returns available slots.
4. The AI offers them.
5. The customer picks one.
6. The backend checks availability again.
7. The backend creates the appointment.
8. The calendar event is created.
9. The AI confirms the appointment after success.
10. The backend sends the customer a confirmation.

## Workflow C: Appointment Cancellation

1. The customer asks to cancel.
2. The AI identifies the appointment and verifies the caller.
3. The backend checks the cancellation rules.
4. The backend updates the appointment.
5. The calendar event is removed.
6. The AI confirms the cancellation.
7. The backend sends the customer a confirmation.

## Workflow D: Appointment Rescheduling

1. The customer asks to move an appointment.
2. The AI finds the appointment and verifies the caller.
3. The backend checks availability.
4. The customer picks a new slot.
5. The backend validates it.
6. The appointment and calendar are updated.
7. The AI confirms the change.
8. The backend sends the customer a confirmation.

## Workflow E: Missed-Call Recovery

1. An inbound call is abandoned or fails (a missed call, as defined in section 1.4).
2. The backend receives the call event.
3. The backend checks whether recovery is possible.
4. A follow-up task is created for the business's staff.
5. The call outcome is recorded.
6. Staff can review unresolved cases.

## Workflow F: Human Handoff

1. The AI detects a reason to hand over.
2. The AI starts the transfer.
3. Retell performs the transfer.
4. The backend records the handoff.
5. If the transfer fails, the fallback applies.
6. A follow-up task is created when needed.

## Workflow G: Invoice and Payment (phase 4)

1. The AI collects the customer's phone number and email address.
2. The backend creates the invoice for the full price of the service.
3. The backend sends the invoice by SMS and email.
4. The customer pays on the provider's page.
5. The provider notifies the backend, which verifies the notice.
6. The invoice is marked paid and the booking is confirmed.
7. The customer is told by SMS and email.

## Workflow H: Scheduled Report (phase 3)

1. The schedule set by the business comes due.
2. The backend builds the report for that business and period.
3. The backend emails it to the business's recipients.
4. A failed send is retried, then raised as a task.

---

# 6. Technical Architecture Requirements

## 6.1 Architecture Overview

A modular, multi-tenant architecture.

### Core Components

**Frontend**
- Business dashboard.
- Authentication.
- Calls, CRM, appointments, tasks, and invoices screens.
- Business settings and staff management.
- Platform administration.

**Backend**
- Authentication and authorization.
- Tenant management.
- Business configuration.
- Retell integration.
- CRM, call, appointment, task, messaging, and invoice services.
- Dashboard analytics and scheduled reports.
- Background jobs.

**External Services**
- Retell AI: voice.
- Google Calendar: scheduling.
- SMS provider: texts to customers.
- Email provider: emails to customers and reports to businesses.
- Payment provider: invoices and payments (phase 4).
- Database: all application data.

## 6.2 Integration Strategy

All external services are called from the backend. The frontend never talks to them directly and never sees their credentials.

The backend has an internal abstraction for each: voice, calendar, SMS, email, and payments. Business logic does not depend on one provider's SDK.

## 6.3 Webhook Handling

Applies to Retell, and to the payment, SMS, and email providers.

- Verify each request with the provider's supported mechanism.
- Validate the payload.
- Identify the correct business.
- Handle duplicate deliveries.
- Process events idempotently.
- Record the event and its processing state.
- Handle retries and failures.
- Do not block the response with long-running work.

## 6.4 Data Isolation

Every business-owned entity is tenant-scoped: customers, leads, calls, appointments, tasks, services, messages, invoices, staff, and configuration.

Because businesses log in themselves, separation is enforced in two places:

- **Service layer:** every query runs through a client locked to one business.
- **Database layer:** row-level rules stop a query from reading or writing another business's rows, even if the service layer has a bug.

## 6.5 Audit and Operational Logging

A full audit dashboard is not part of the MVP. Internal logging is required for:

- Authentication events.
- Configuration changes.
- Appointment and invoice changes.
- Platform administrator access to a business's data.
- Call, webhook, and integration failures.
- Administrative actions.

## 6.6 Technology Stack

| Layer | Choice |
|---|---|
| Language | TypeScript |
| Application | Next.js on Vercel: dashboard, API, Retell tool endpoints, and webhooks in one app |
| UI | Tailwind CSS and shadcn/ui |
| Database | PostgreSQL on Neon |
| Database access | Prisma |
| Login | Better Auth, with accounts stored in the platform's own database |
| Background jobs | A jobs table in PostgreSQL, run every minute by a scheduled request |
| Voice | Retell AI |
| Calendar | Google Calendar API |
| SMS | To be decided (section 9) |
| Email | Provider to be decided (section 9), sending from the platform's own domain |
| Payments | Stripe |

---

# 7. Non-Functional Requirements

## Security
- Secure password storage.
- Role-based authorization.
- Tenant-level data isolation in the service layer and the database.
- Encrypted communication.
- Secure storage of integration credentials.
- Protection against unauthorized API access.

## Reliability
- Idempotent webhook processing.
- Retries for recoverable integration failures.
- Graceful handling of voice, calendar, messaging, and payment outages.
- Consistent appointment, customer, and invoice records.

## Performance
- Dashboard APIs return quickly.
- Lists are paginated.
- Large transcripts and recordings load only when opened.
- Tool calls answer fast enough for a live phone conversation.
- Long-running work runs in the background.

## Scalability
- Many independent businesses.
- Per-business Retell configuration.
- Growing call volume.
- Modular integrations.
- No business-specific or industry-specific hardcoding.

## Privacy and Compliance

Rules that apply to every business:

- Restrict recordings and transcripts to that business's users.
- Define data retention.
- State at the start of each call that it is recorded, because some US states require every party's consent.
- Text and email a customer only with their consent, and honour opt-outs.
- Keep card details out of calls and out of the platform.
- Do not expose unnecessary customer information to the AI agent.

Rules that depend on the business:

- **Healthcare businesses** (clinics, medical spas): HIPAA applies. This needs signed agreements (BAAs) with the business and with every vendor that handles its recordings, transcripts, messages, or customer data. Messages carry no health details.
- **Law offices:** calls can be confidential and privileged. Recording, storage, and who may see a transcript need the firm's agreement.
- **Other industries:** review any sector rules before onboarding.

The first businesses are in retail, law, and other services. Healthcare businesses are not onboarded until the agreements above are signed.

---

# 8. Out of Scope for MVP

| Feature | When |
|---|---|
| Outbound AI calls | Later |
| WhatsApp messaging | Later |
| Public self-service sign-up | Later |
| Refunds, subscriptions, and recurring billing | Later |
| A user belonging to more than one business | Later |
| More than one calendar or location per business | Later |
| Calendar and booking systems other than Google Calendar | Later |
| Importing events the business created itself as appointments | Later |
| Configurable workflow builder | Later |
| Advanced analytics and AI quality scoring | Later |

---

# 9. Decisions and Open Questions

## Decided

| Topic | Decision |
|---|---|
| Countries | United States only. |
| First industries | Retail and home (for example furniture), law offices, and other service businesses. Healthcare businesses come later. |
| Payment provider | Stripe, through Stripe Connect. Each business connects its own Stripe account. The platform has one Stripe account that never holds a business's money (section 4.11). |
| Invoice amount | The full price of the service, as the business sets it. The AI never chooses an amount. |
| Email sender | The platform's own domain, showing the business's name. |
| Email address taken by voice | The AI spells the address back letter by letter and uses it once the caller agrees. |
| Number setup | The business keeps its number and forwards calls to the agent's number. |
| Agent script | One general script for every business, filled from that business's settings. |
| Product name | CareDesk AI for now. Revisit before launch. |

## Still open

| # | Question | Needed for |
|---|---|---|
| 1 | Where is the platform company registered? The platform's Stripe account must be opened in a country Stripe supports, and that country can limit which businesses may connect. Not answered yet. | Phase 4 |
| 2 | Which SMS provider, and how is each business registered as a sender (A2P 10DLC)? What does it cost per business? To be researched. | Phase 3 |
| 3 | Which email provider? To be researched. | Phase 3 |
| 4 | What must the agent say about recording, and what consent must be stored for texts and emails? | Before real customers |
| 5 | Law offices: what do firms need agreed about recording and who may read a transcript? | Before the first law office |
| 6 | Healthcare: which vendors will sign the agreements HIPAA needs? | Before the first healthcare business |
| 7 | Pricing: per business, per minute, or both? What does a call cost to serve? | Before launch |

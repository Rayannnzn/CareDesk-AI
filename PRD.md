# Product Requirements Document (PRD)

## AI Receptionist & Business CRM Platform

  Field              Details
  ------------------ -----------------------------------------------------
  Product            AI Receptionist & Business CRM Platform
  Document           Product Requirements Document (full product)
  Version            2.0
  Status             Updated for the general-business direction
  Primary users      Any business that takes customer calls, for example
                     furniture stores, clinics, medical spas, law offices
  Target country     United States
  Core interface     Web-based business dashboard and CRM
  Voice platform     Retell AI
  Backend approach   Custom, API-first, multi-tenant backend
  MVP detail         See PRD-MVP.md

**Changed in 2.0:** the product is for any business that takes calls,
not clinics only. Each business logs in to its own account. The AI agent
is deployed on the business's phone number. SMS, email, and emailed
reports are in scope. Invoices and payment are the final phase. WhatsApp
moves to later.

------------------------------------------------------------------------

## 1. Executive Summary

The product is a multi-tenant CRM for any business that takes customer
calls: furniture stores, clinics, medical spas, law offices, and others.

A **Retell AI** agent is deployed on each business's phone number. It
answers calls, captures leads, answers questions, and books appointments
where the business takes them. A custom backend validates and executes
every operation and connects the agent to the CRM, the calendar, SMS,
email, and, in the final phase, invoices and payments.

Each business logs in to its own account. There it sees every customer
with their calls, recordings, transcripts, summaries, leads,
appointments, messages, invoices, and follow-up tasks, and it configures
its own settings. Reports are emailed to the addresses the business
chooses.

In the final phase the agent sends the customer an invoice by SMS and
email, using the number and email address given on the call. The
customer pays on the payment provider's page. The booking is confirmed
only after the provider confirms the payment.

### Product principle

**The AI handles conversations. The backend validates and executes
business operations. The CRM records the source of truth.**

The AI must never claim that a booking, cancellation, payment, refund,
or invoice action succeeded until the backend has confirmed the result.
A caller saying they have paid is not proof of payment.

------------------------------------------------------------------------

## 2. Product Vision

Build a reliable business operations platform that enables a business to
manage customer interactions and routine administrative workflows
through one system.

The initial product should focus on a narrow, high-value set of business
workflows and expand after those workflows are proven in real customer
environments.

### 2.1 Problem statement

Businesses often manage customer interactions across disconnected tools:

-   Phone systems for inbound and outbound calls.
-   Separate calendars for appointments.
-   Payment processors for deposits and balances.
-   Email and WhatsApp for customer communication.
-   Spreadsheets or CRMs for lead and customer records.
-   Manual processes for reminders and follow-ups.

This fragmentation can lead to missed leads, duplicate data, delayed
responses, booking errors, missed appointments, and poor visibility into
business performance.

### 2.2 Proposed solution

Provide one platform that:

1.  Answers and places calls through AI voice agents.
2.  Creates and manages leads and customer records.
3.  Checks availability and manages appointments.
4.  Initiates payment collection through the business's connected payment
    account.
5.  Tracks payment and invoice status using verified provider events.
6.  Sends transactional SMS and email messages.
7.  Records every relevant interaction in a unified customer timeline.
8.  Gives business staff visibility and control through a dashboard.
9.  Emails scheduled reports to each business.

------------------------------------------------------------------------

## 3. Goals and Non-Goals

### 3.1 Product goals

-   Reduce missed inbound calls.
-   Capture and qualify leads from phone conversations.
-   Automate routine appointment workflows.
-   Reduce manual confirmation and reminder work.
-   Provide reliable payment and invoice status tracking.
-   Centralize customer interaction history.
-   Support multiple independent business tenants.
-   Allow staff to review, correct, and take over AI-managed workflows.
-   Provide operational reporting and AI agent performance metrics.

### 3.2 Initial success metrics

The platform should collect data to measure:

  -----------------------------------------------------------------------
  Metric                              Definition
  ----------------------------------- -----------------------------------
  Call answer rate                    Answered inbound calls divided by
                                      eligible inbound calls

  Lead capture rate                   Calls that produce a valid lead
                                      divided by eligible lead calls

  Booking conversion rate             Qualified leads that result in
                                      confirmed bookings

  Booking completion rate             Successfully created appointments
                                      divided by booking attempts

  Missed-call recovery rate           Missed calls that later result in a
                                      meaningful contact

  No-show rate                        Appointments marked no-show divided
                                      by appointments due

  Payment collection rate             Successful payments divided by
                                      payment requests

  Automation success rate             Workflows completed successfully
                                      divided by workflows attempted

  Human handoff rate                  Conversations transferred to staff
                                      divided by conversations handled
  -----------------------------------------------------------------------

Targets should be established after collecting baseline data from pilot
businesses. Do not assume arbitrary targets before measuring actual
operations.

### 3.3 Non-goals for the initial release

The first release will not attempt to:

-   Replace a business's own industry system, such as an electronic
    health record or a legal practice-management system.
-   Give medical, legal, or other professional advice.
-   Store detailed businessal records unless a separate compliant scope is
    approved.
-   Replace the business's accounting platform.
-   Provide a general-purpose marketing automation suite.
-   Support every calendar, payment, email, and messaging provider at
    launch.
-   Guarantee that AI can resolve every customer request without staff
    involvement.

------------------------------------------------------------------------

## 4. Target Users and Personas

### 4.1 Business owner / administrator

Needs to: - Configure the business and its integrations. - View leads,
calls, appointments, payments, and invoices. - Review AI performance. -
Manage staff access and operational settings. - Understand whether the
system is reducing missed opportunities.

### 4.2 Receptionist / front-desk staff

Needs to: - Review customer records and call history. - Manage
appointments. - Follow up with leads. - Handle escalated calls and
customer requests. - Update statuses and add internal notes.

### 4.3 Service provider

Needs to: - View their assigned appointments. - See relevant appointment
information. - Receive schedule updates. - Have access only to
information necessary for their role.

### 4.4 Platform administrator

Needs to: - Manage tenants and platform configuration. - Monitor
integration and webhook health. - Investigate failed workflows. -
Support tenant onboarding. - Enforce platform-wide security and
operational policies.

### 4.5 Customer

Needs to: - Call the business and receive accurate information. - Book,
cancel, or reschedule appointments. - Receive confirmations and
reminders. - Pay a requested deposit or invoice. - Reach a human when
necessary. - Control communication preferences and opt-outs.

------------------------------------------------------------------------

## 5. Product Scope

### 5.1 Core modules

1.  Authentication and tenant management
2.  Business settings and staff management
3.  Retell AI voice integration
4.  Call management and conversation intelligence
5.  CRM: customers and leads
6.  Appointment management
7.  Payment management
8.  Invoice management
9.  SMS messaging (WhatsApp later)
10. Email communication
11. Tasks and follow-ups
12. Automation and workflow orchestration
13. Analytics and reporting
14. Integration management
15. Audit logs and operational monitoring

### 5.2 MVP priority definitions

-   **P0 --- Must have:** Required for a usable pilot.
-   **P1 --- Should have:** Important, but can follow the first working
    release.
-   **P2 --- Later:** Valuable enhancement after core workflows are
    stable.

------------------------------------------------------------------------

## 6. Functional Requirements

## 6.1 Authentication and Tenant Management

**Priority: P0**

The system must support multiple independent businesses using the same
platform.

Requirements:

-   Users can register, sign in, sign out, and reset passwords.
-   A business can be created as a tenant.
-   A user can be invited to a tenant.
-   A user can belong to one or more tenants if permitted by the
    platform's access model.
-   Tenant data must be isolated.
-   Every business-owned record must be associated with a tenant.
-   Tenant settings must be configurable independently.
-   Platform administrators must have separate, controlled
    administrative access.

### Roles and permissions

  -----------------------------------------------------------------------
  Role                                Typical permissions
  ----------------------------------- -----------------------------------
  Platform admin                      Platform-wide tenant and
                                      operational administration

  Business owner                      Full access to their business's
                                      configuration and records

  Business admin                      Manage staff, integrations, and
                                      business operations

  Receptionist                        Manage customers, calls, leads, and
                                      appointments

  Service provider                    View assigned schedule and
                                      permitted customer details

  Read-only staff                     View explicitly permitted records
  -----------------------------------------------------------------------

Permissions must be enforced by the backend, not merely hidden in the
frontend.

## 6.2 Business Configuration and Onboarding

**Priority: P0**

A business must be able to configure:

-   Business name and contact details.
-   Industry.
-   Address and operating timezone.
-   Business hours and holidays.
-   Services and service durations.
-   Appointment rules and booking buffers.
-   Staff members and appointment ownership.
-   Supported communication channels.
-   Retell agent and phone-number mapping.
-   Calendar connection.
-   Payment provider connection.
-   SMS and email configuration.
-   Consent and communication policies.
-   Report recipients and schedule.
-   Which features are switched on, such as appointments and invoices.

The platform should show integration connection status and explain when
an integration needs attention.

## 6.3 Retell AI Voice Integration

**Priority: P0**

Retell AI is the voice conversation layer. The custom backend is
responsible for validating and executing business operations.

### Inbound calling

The system must:

-   Receive Retell call events through secure webhooks.
-   Identify the receiving tenant and configured agent.
-   Capture caller phone number and call metadata where available.
-   Create or match a customer record.
-   Support configured inbound call workflows.
-   Allow the agent to invoke approved backend tools.
-   Record call outcome and relevant metadata.
-   Support transfer or escalation to business staff where configured.
-   Handle missed, failed, and abandoned calls.

### Outbound calling

The system should support:

-   Staff-initiated outbound calls.
-   Approved automated calls, such as appointment reminders or lead
    follow-ups.
-   Campaign or batch call scheduling in a later release.
-   Per-tenant caller ID and agent configuration.
-   Call attempt limits and retry policies.
-   Consent, opt-out, calling-hour, and do-not-call enforcement.
-   Recording of call outcomes and follow-up actions.

Outbound campaigns must not launch until consent and applicable
calling-law requirements have been reviewed for the relevant countries.

### Retell custom tools

The backend should expose narrowly scoped tools such as:

  Tool                        Purpose
  --------------------------- -------------------------------------
  `find_or_create_customer`   Identify or create a customer
  `get_customer_context`      Retrieve permitted customer context
  `check_availability`        Return available appointment slots
  `create_appointment`        Create a booking after validation
  `get_appointment`           Retrieve appointment details
  `cancel_appointment`        Cancel an eligible booking
  `reschedule_appointment`    Change an eligible booking
  `create_payment_link`       Create a payment request
  `get_payment_status`        Return verified payment status
  `create_invoice`            Create an invoice when permitted
  `send_confirmation`         Trigger an approved notification
  `request_human_handoff`     Escalate to business staff

Tool contracts must define required inputs, validation, authorization,
response schemas, and error codes.

### Voice workflow safeguards

-   The agent must not be allowed to access arbitrary tenant data.
-   The backend must derive tenant identity from trusted configuration
    and authenticated integration context, not an AI-supplied tenant ID
    alone.
-   Sensitive actions must require appropriate validation.
-   Repeated tool calls must not create duplicate side effects.
-   Tool responses must clearly distinguish success, failure, pending,
    and human-review-required states.
-   The agent must communicate uncertainty rather than inventing
    results.

## 6.4 Call Management and Conversation Intelligence

**Priority: P0 for call history; P1 for advanced analysis**

Each call record should support:

-   Tenant ID.
-   Customer ID, when identified.
-   Retell call ID.
-   Direction: inbound or outbound.
-   Caller and destination numbers.
-   Start time, end time, and duration.
-   Call status and termination reason.
-   Assigned agent.
-   Recording reference, if recording is enabled and lawful.
-   Transcript reference or content.
-   AI-generated summary.
-   Call outcome.
-   Follow-up requirement.
-   Related lead or appointment.

The CRM should provide a call detail view containing the available
recording, transcript, summary, outcome, and related customer activity.

Advanced capabilities may include: - Intent classification. - Call
outcome classification. - Sentiment or quality indicators. - Topic
extraction. - Follow-up recommendations. - Agent performance reporting.

These AI-derived fields must be treated as suggestions or
classifications, not unquestionable facts.

## 6.5 CRM: Customer Management

**Priority: P0**

The CRM must provide a unified customer profile.

### Customer fields

-   Customer ID.
-   Tenant ID.
-   First and last name.
-   Phone number.
-   Email address.
-   Preferred communication channel.
-   Communication consent and opt-out status.
-   Customer status.
-   Lead source.
-   Assigned staff member.
-   Tags.
-   Internal notes.
-   Created and updated timestamps.

Sensitive information should be minimized. Do not collect businessal
details unless the product has an approved, compliant need to do so.

### Customer profile sections

-   Overview.
-   Calls and recordings.
-   Transcripts and summaries.
-   Appointments.
-   Payments.
-   Invoices.
-   SMS messages.
-   Emails.
-   Tasks and follow-ups.
-   Activity timeline.

The system should avoid duplicate customer records where reliable
matching is possible. Ambiguous matches should be flagged for staff
review rather than automatically merged.

## 6.6 Lead Management

**Priority: P0**

Requirements:

-   Create leads from inbound calls and configured sources.
-   Support manual lead creation.
-   Capture lead source and acquisition channel.
-   Track lead status.
-   Assign leads to staff.
-   Add notes and tags.
-   Record qualification information.
-   Create follow-up tasks.
-   Convert a lead into a customer or link it to an existing customer.
-   Record lost-lead reasons.

Suggested lead statuses:

-   New
-   Contacted
-   Qualified
-   Appointment booked
-   Follow-up required
-   Converted
-   Lost

Lead status transitions should be configurable where necessary and
recorded in the activity history.

## 6.7 Appointment Management

**Priority: P0**

The system must support:

-   Availability lookup.
-   Appointment creation.
-   Appointment retrieval.
-   Cancellation.
-   Rescheduling.
-   Appointment status tracking.
-   Staff or service provider assignment.
-   Service and duration selection.
-   Customer notifications.
-   Calendar synchronization.
-   Conflict detection.

### Appointment statuses

-   Requested
-   Pending confirmation
-   Confirmed
-   Rescheduled
-   Cancelled
-   Completed
-   No-show

The exact status workflow may vary by business.

### Booking requirements

Before confirming a booking, the backend must:

1.  Validate the tenant and customer.
2.  Validate the requested service and appointment duration.
3.  Check business hours and relevant booking rules.
4.  Check current calendar availability.
5.  Prevent concurrent bookings for the same unavailable slot.
6.  Create the calendar event.
7.  Persist the appointment and provider reference.
8.  Return a confirmed result only after successful creation.

The system must handle partial failures. For example, if the calendar
event is created but the database update fails, a reconciliation process
must detect and repair or flag the inconsistency.

### Calendar provider strategy

For the first release, choose one provider as the primary integration.

Potential providers: - Google Calendar API. - Cal.com API.

The system should use an internal calendar-provider interface so another
provider can be added without rewriting appointment business logic.

## 6.8 Payment Management

**Priority: Final phase**

The platform should allow each business to connect its own eligible
payment account.

### Stripe integration

Use Stripe Connect where the platform's country, account eligibility,
business countries, and intended funds flow support the required
configuration.

The business should remain the merchant receiving the customer's payment
unless a separately reviewed business and legal model specifies
otherwise.

Requirements:

-   Connect or onboard a business payment account.
-   Store the connected account reference securely.
-   Create payment requests for the correct business.
-   Support deposits and full payments.
-   Store payment provider references.
-   Receive and verify Stripe webhook events.
-   Track successful, failed, pending, and refunded payments.
-   Support payment reconciliation.
-   Prevent duplicate payment records and duplicate fulfillment.

### Payment statuses

-   Not requested
-   Pending
-   Processing
-   Paid
-   Failed
-   Cancelled
-   Partially refunded
-   Refunded

The application must never mark a payment as paid merely because a
customer or AI agent says it was paid. Payment status must be based on
verified provider data.

### Payment webhook handling

-   Verify webhook signatures.
-   Store provider event IDs.
-   Process events idempotently.
-   Handle out-of-order and duplicate events.
-   Record event processing status.
-   Retry transient failures.
-   Provide a reconciliation mechanism for unresolved records.

### Country and eligibility constraint

Stripe availability and Connect capabilities vary by country and account
type. The platform must validate eligibility before selecting Stripe
Connect as the production payment architecture.

If Stripe Connect is unavailable for the platform's operating structure,
evaluate a compliant alternative provider or supported platform
arrangement. Do not route all business funds through the platform's own
account as an assumed workaround.

## 6.9 Invoice Management

**Priority: Final phase**

The platform should support:

-   Creating an invoice through the business's connected payment provider.
-   Associating an invoice with a customer.
-   Associating an invoice with an appointment where applicable.
-   Invoice number and provider reference.
-   Amount, currency, tax, and line items.
-   Due date.
-   Invoice status.
-   Hosted invoice URL or PDF reference.
-   Sending invoice notifications.
-   Tracking paid, unpaid, overdue, void, and uncollectible states where
    supported.

Invoice status must be synchronized from verified provider events or
provider API retrieval.

Invoices and payment links are separate concepts. The system must model
them separately.

### Invoice on a call

1.  The AI agent collects the customer's phone number and email address.
2.  The backend creates the invoice for the amount the business has
    configured. The agent does not choose the amount.
3.  The backend sends the invoice by SMS and email.
4.  The customer pays on the provider's page.
5.  If the customer says they have paid, the agent checks the verified
    status with the backend.
6.  The booking is confirmed only when the provider has confirmed the
    payment.

## 6.10 WhatsApp Messaging

**Priority: P2 --- Later. SMS and email come first.**

Use an approved WhatsApp Business integration, such as Meta WhatsApp
Cloud API or an eligible provider such as Twilio.

Requirements:

-   Send appointment confirmations.
-   Send appointment reminders.
-   Send cancellation and rescheduling updates.
-   Send payment links.
-   Send invoice notifications.
-   Send approved follow-up messages.
-   Store message content or permitted message metadata.
-   Store provider message IDs.
-   Track delivery and failure status where supported.
-   Handle inbound replies where included in the selected integration.
-   Respect customer opt-in, opt-out, template, and messaging-window
    requirements.

The system must not assume that every outbound WhatsApp message can be
sent as free-form text. Applicable templates and platform policies must
be followed.

## 6.11 Email Communication

**Priority: P0 for essential transactional messages**

Requirements:

-   Send booking confirmations.
-   Send appointment reminders.
-   Send cancellation and rescheduling notices.
-   Send payment and invoice notifications.
-   Send configured follow-ups.
-   Send scheduled reports to each business's chosen recipients.
-   Store provider message IDs and delivery status where available.
-   Handle delivery failures and retries.
-   Support tenant-specific sender identity where verified.

An email provider adapter should allow providers such as Resend or
SendGrid to be used without changing core workflow logic.

## 6.12 Tasks and Follow-ups

**Priority: P1**

The system should support:

-   Manual task creation.
-   AI-suggested follow-up tasks.
-   Missed-call callbacks.
-   Lead follow-ups.
-   Unpaid invoice follow-ups.
-   Appointment-related tasks.
-   Staff assignment.
-   Due dates and priority.
-   Task status.
-   Completion history.

AI-generated tasks should be reviewable and should not silently create
high-impact commitments.

## 6.13 Automation and Workflow Orchestration

**Priority: P0 for core workflows; P1 for configurable automation
builder**

The backend should provide reusable workflows for:

### Workflow A: Inbound call and lead capture

1.  Receive call event.
2.  Identify tenant and Retell agent.
3.  Find or create customer.
4.  Record call.
5.  Capture lead details and intent.
6.  Create or update lead.
7.  Create follow-up task if required.
8.  Send permitted follow-up communication.
9.  Update customer timeline.

### Workflow B: Appointment booking

1.  Customer requests an appointment.
2.  Agent collects required details.
3.  Backend checks availability.
4.  Backend validates booking rules.
5.  Backend creates calendar event.
6.  Backend persists appointment.
7.  Backend optionally creates a deposit request.
8.  Backend sends confirmation.
9.  CRM timeline is updated.

### Workflow C: Appointment cancellation

1.  Verify customer and appointment.
2.  Validate cancellation policy.
3.  Cancel appointment in calendar.
4.  Update internal appointment status.
5.  Trigger any required refund workflow only when explicitly authorized
    and supported.
6.  Send cancellation confirmation.
7.  Record the activity.

### Workflow D: Appointment rescheduling

1.  Verify customer and appointment.
2.  Check requested new availability.
3.  Apply business rescheduling rules.
4.  Update calendar event.
5.  Update internal appointment record.
6.  Notify customer and relevant staff.
7.  Record the activity.

### Workflow E: Payment collection

1.  Determine amount and purpose from trusted business configuration or
    authorized staff input.
2.  Create payment request for the correct business.
3.  Send payment link through an approved channel.
4.  Receive provider webhook.
5.  Verify and process payment event.
6.  Update payment record.
7.  Update related appointment or invoice state according to configured
    rules.
8.  Notify customer and staff.
9.  If the customer tells the AI agent they have paid, the agent checks
    the verified status before confirming anything.

### Workflow F: Missed-call recovery

1.  Detect eligible missed call.
2.  Check customer identity and contact permissions.
3.  Create or update lead.
4.  Create callback task.
5.  Send an approved message if permitted.
6.  Optionally schedule an outbound AI call within configured rules.
7.  Track recovery outcome.

### Workflow reliability

-   Workflows must have explicit states.
-   Each action must be traceable.
-   Transient failures should be retried safely.
-   Non-retryable failures should be surfaced for staff review.
-   External side effects must be idempotent.
-   Workflow state must survive process restarts.
-   Notifications should not block successful appointment or payment
    persistence.

## 6.14 Unified Customer Activity Timeline

**Priority: P0**

Every customer profile should provide a chronological view of relevant
events:

-   Lead created or updated.
-   Inbound or outbound call.
-   Call transcript or summary available.
-   Appointment requested, booked, changed, or cancelled.
-   Payment requested, completed, failed, or refunded.
-   Invoice created, sent, or paid.
-   SMS message sent or received.
-   Email sent or received where supported.
-   Task created or completed.
-   Staff note added.

Each activity should include its event type, timestamp, actor or source,
status, and a reference to the underlying record.

## 6.15 Dashboard and Analytics

**Priority: P1**

The dashboard should show tenant-scoped metrics:

-   Total calls.
-   Inbound and outbound calls.
-   Answered and missed calls.
-   Leads created.
-   Qualified leads.
-   Appointments booked.
-   Appointments cancelled.
-   No-shows.
-   Payments collected.
-   Outstanding payment requests.
-   Invoices paid and overdue.
-   Follow-up tasks due.
-   Automation failures requiring attention.

Filters should include date range, staff member, agent, service, and
relevant status.

Revenue reporting must distinguish payment amounts, refunds, taxes,
platform fees, and provider-reported balances where data is available.
Do not treat invoice totals or payment requests as collected revenue.

Each business chooses its report recipients and a schedule in its
settings. The platform emails the report on that schedule.

## 6.16 Human Handoff and Staff Control

**Priority: P0**

The platform must provide a way to escalate a call or workflow to a
human.

Examples: - Customer requests a human. - AI confidence is
insufficient. - Customer raises a complaint. - Payment or booking state
is ambiguous. - Request falls outside configured services. - A sensitive
or policy-restricted issue arises.

The system should capture the reason for escalation and provide staff
with relevant, permitted context.

## 6.17 SMS Messaging

**Priority: Phase 3**

Requirements:

-   Send appointment confirmations.
-   Send cancellation and rescheduling updates.
-   Send invoice and payment links in the final phase.
-   Store provider message IDs and delivery status where supported.
-   Register each business as a sender where carriers require it.
-   Respect customer consent and opt-outs.
-   Keep health details out of messages for healthcare businesses.

An SMS provider adapter should allow the provider to be replaced
without changing core workflow logic.

------------------------------------------------------------------------

## 7. User Journeys

### 7.1 New inbound lead

1.  A prospective customer calls the business.
2.  Retell AI answers.
3.  The agent collects contact details and service interest.
4.  Backend finds or creates a customer.
5.  Backend creates a lead and links the call.
6.  If appropriate, the agent checks appointment availability.
7.  The customer books or requests follow-up.
8.  CRM timeline records the interaction.
9.  Staff can review the lead and call summary.

### 7.2 Customer books an appointment

1.  Customer calls or contacts the business through a supported channel.
2.  AI collects booking information.
3.  Backend checks availability.
4.  Customer selects a valid slot.
5.  Backend creates the calendar event and internal appointment.
6.  If a deposit is required, backend creates a payment request.
7.  Customer receives the appropriate confirmation or pending-payment
    message.
8.  Payment status is updated only after provider verification.
9.  CRM displays the appointment and payment state.

### 7.3 Customer cancels an appointment

1.  Customer requests cancellation.
2.  System identifies the customer and appointment.
3.  Backend validates cancellation eligibility.
4.  Calendar and internal appointment records are updated.
5.  Any refund is handled through a separate authorized workflow.
6.  Customer and staff receive appropriate notifications.
7.  Timeline records the event.

### 7.4 Staff reviews a call

1.  Staff opens the call list.
2.  Staff filters by date, status, or agent.
3.  Staff opens a call.
4.  Staff reviews transcript, recording, summary, and outcome where
    available.
5.  Staff opens the linked customer or lead.
6.  Staff creates a follow-up task or updates the record.

------------------------------------------------------------------------

## 8. Information Architecture

### 8.1 Main navigation

-   Overview
-   CRM
    -   Contacts
    -   Leads
    -   Tasks
-   Calls
    -   All Calls
    -   Recordings
    -   Transcripts
-   Appointments
    -   Calendar
    -   Upcoming
    -   Completed
    -   Cancelled
-   Payments
-   Invoices
-   Messages
    -   SMS
    -   Email
-   AI Agents
-   Automations
-   Analytics
-   Staff
-   Integrations
-   Settings

Navigation and data visibility must depend on role permissions.

### 8.2 Key screens

**Overview dashboard** - Operational KPIs. - Today's appointments. -
Recent calls. - New leads. - Pending tasks. - Failed workflows or
integration alerts.

**Customer detail** - Customer information. - Lead status. - Unified
timeline. - Calls and transcripts. - Appointments. - Payments and
invoices. - Messages. - Notes and tasks.

**Call detail** - Call metadata. - Recording reference/player where
permitted. - Transcript. - AI summary. - Outcome and intent. - Linked
customer and lead. - Follow-up actions.

**Appointment detail** - Customer. - Service. - Staff member. - Date,
time, timezone, and duration. - Calendar provider reference. -
Appointment status. - Payment/deposit status. - Communication history.

**Integration settings** - Provider. - Connection state. - Connected
account or resource reference. - Granted permissions. - Last successful
synchronization. - Last error. - Reconnect or disconnect action.

------------------------------------------------------------------------

## 9. High-Level Data Model

The following is a conceptual model, not a final database schema. Exact
fields, constraints, indexes, and relations must be finalized during
technical design.

### 9.1 Core entities

  Entity               Purpose
  -------------------- ------------------------------------------------
  Tenant               Business account
  User                 Platform user
  TenantMembership     User-to-tenant role and permissions
  StaffProfile         Business staff details
  Customer             Unified customer record
  Lead                 Sales or appointment opportunity
  Call                 Inbound/outbound call metadata
  CallRecording        Recording reference and metadata
  Transcript           Transcript content or secure reference
  CallSummary          AI-generated summary and classification
  Service              Business service catalog
  Appointment          Internal appointment record
  CalendarConnection   Tenant calendar integration
  PaymentConnection    Tenant payment provider connection
  Payment              Payment request and provider status
  Invoice              Invoice metadata and provider reference
  Message              Email or messaging record
  Task                 Follow-up and operational task
  Automation           Workflow definition/configuration
  WorkflowExecution    Durable workflow instance and state
  WebhookEvent         Received provider event and processing state
  Activity             Customer timeline event
  AuditLog             Security-sensitive and administrative activity

### 9.2 Relationship principles

-   Tenant-owned records must carry a tenant association.
-   Customer records belong to a tenant.
-   Calls may be linked to a customer and lead.
-   Appointments belong to a tenant and are linked to a customer.
-   Payments and invoices belong to a tenant and may reference a
    customer and appointment.
-   Messages are linked to a tenant and, where possible, a customer.
-   Workflow executions reference the triggering event and affected
    records.
-   Provider identifiers must be stored separately from internal IDs.
-   A customer timeline should reference underlying records rather than
    duplicate all their data.

### 9.3 Data integrity

-   Use database transactions for related internal writes.
-   Use unique constraints for provider event IDs within the
    provider/account scope.
-   Use idempotency keys for external side effects.
-   Use explicit status enums or controlled status tables.
-   Store timestamps in UTC and retain the relevant business timezone.
-   Use currency-aware decimal or integer minor-unit representations;
    never floating-point arithmetic for money.
-   Define retention and deletion policies for recordings and
    transcripts.

------------------------------------------------------------------------

## 10. API and Integration Requirements

### 10.1 API principles

-   Version public APIs.
-   Validate request bodies and query parameters.
-   Enforce tenant authorization on every tenant-owned operation.
-   Use consistent response and error formats.
-   Support pagination and filtering for list endpoints.
-   Apply rate limits to sensitive and expensive operations.
-   Use idempotency keys for create operations with external side
    effects.
-   Maintain request IDs and structured logs.

### 10.2 Example API groups

These are illustrative route groups, not finalized API contracts.

``` text
/api/v1/auth
/api/v1/tenants
/api/v1/users
/api/v1/customers
/api/v1/leads
/api/v1/calls
/api/v1/appointments
/api/v1/payments
/api/v1/invoices
/api/v1/messages
/api/v1/tasks
/api/v1/automations
/api/v1/analytics
/api/v1/integrations

/api/v1/webhooks/retell
/api/v1/webhooks/stripe
/api/v1/webhooks/sms
/api/v1/webhooks/email
```

Webhook routes must use provider-specific signature verification and
event validation. They must not rely on normal browser-session
authentication.

### 10.3 Provider adapters

Use internal interfaces for external services:

-   `VoiceProvider`
-   `CalendarProvider`
-   `PaymentProvider`
-   `MessagingProvider`
-   `EmailProvider`

Provider-specific logic should be isolated behind adapters. Core
appointment and payment business rules should not depend directly on one
provider's SDK.

### 10.4 Integration requirements

**Retell AI** - Agent and phone number configuration. - Secure webhook
processing. - Custom tool invocation. - Call lifecycle tracking. -
Recording and transcript retrieval or event handling as supported by the
selected Retell configuration.

**Calendar** - OAuth or supported secure connection flow. - Availability
and event management. - Token refresh. - Conflict detection. -
Synchronization and reconciliation.

**Stripe** - Supported Connect onboarding model. - Connected account
mapping. - Checkout/payment creation. - Invoice operations. - Signed
webhook handling. - Refund operations with authorization and audit
trail.

**WhatsApp (later)** - Business account and sender configuration. - Template and
messaging-window compliance. - Inbound and outbound message events. -
Delivery status handling.

**Email** - Verified sender configuration. - Transactional templates. -
Delivery and bounce events where available.

------------------------------------------------------------------------

## 11. Non-Functional Requirements

### 11.1 Security

-   Enforce tenant isolation at the API and database-access layers.
-   Use secure authentication and authorization.
-   Encrypt traffic in transit.
-   Encrypt sensitive integration credentials at rest.
-   Never expose provider secret keys to the browser or voice model.
-   Verify webhook signatures.
-   Apply least-privilege access.
-   Maintain audit logs for sensitive actions.
-   Protect against common web vulnerabilities.
-   Restrict access to recordings and transcripts.
-   Support secure secret rotation and integration disconnection.

### 11.2 Privacy and compliance

The platform may handle personal information and potentially
health-related information. Compliance obligations depend on customer
location, data type, vendors, and business model.

Before onboarding healthcare customers, determine whether HIPAA or other
healthcare privacy laws apply.

The platform serves many industries. Healthcare rules apply only to
healthcare businesses, such as clinics and medical spas. Other industries
have their own duties, for example confidentiality in a law office, and
these must be reviewed before a business in that industry is onboarded.

Where HIPAA applies: - Execute required Business Associate Agreements
with relevant parties. - Confirm that each vendor and product
configuration supports the intended regulated use. - Apply appropriate
access controls, audit logging, retention, and security safeguards. - Do
not assume that a vendor is compliant merely because it offers a
healthcare-related product.

Also review applicable: - Privacy and data protection laws. - Call
recording and consent laws. - Automated calling and telemarketing
rules. - WhatsApp and messaging policies. - Data residency and
cross-border transfer obligations.

The product must not be marketed as compliant until the relevant
technical, contractual, and legal requirements have been verified.

### 11.3 Reliability

-   Webhook processing must be durable.
-   Background jobs must support retries and dead-letter handling.
-   External provider failures must not silently corrupt internal
    records.
-   Workflows must support idempotent replay or reconciliation.
-   Integration health must be observable.
-   Critical state transitions must be auditable.

### 11.4 Performance

Initial engineering targets should be validated through load testing.
Proposed starting objectives:

-   Standard dashboard API requests: p95 under 500 ms, excluding
    external provider latency.
-   Webhook acknowledgement: return promptly after durable event
    acceptance.
-   Long-running provider operations: execute asynchronously where
    appropriate.
-   List views: pagination rather than unbounded record loading.

These are initial engineering targets, not guaranteed service-level
commitments.

### 11.5 Availability and recovery

-   Define production availability objectives before launch.
-   Back up the database regularly.
-   Test restore procedures.
-   Monitor queue depth, failed jobs, webhook lag, and provider errors.
-   Define recovery objectives based on business impact.

------------------------------------------------------------------------

## 12. Suggested Technical Architecture

The architecture should be modular and API-first.

### 12.1 Suggested stack

  Layer             Technology
  ----------------- -----------------------------------------------------------
  Web dashboard     Next.js / React, Tailwind CSS, shadcn/ui
  Backend           Next.js route handlers and server actions, TypeScript
  Database          PostgreSQL on Neon
  ORM               Prisma
  Login             Better Auth
  Background jobs   A jobs table in PostgreSQL, run on a schedule
  Voice             Retell AI
  Payments          Stripe (Connect, if the platform company is eligible)
  Calendar          Google Calendar
  SMS               To be decided
  Email             To be decided
  Hosting           Vercel
  Observability     Structured logs, audit table, error tracking

The stack is a recommendation and may be changed based on delivery
constraints, provider eligibility, and operational needs.

### 12.2 Logical architecture

``` text
Customer
   |
   +---- Phone call ----> Retell AI
   |                         |
   |                         v
   |                  Retell Webhooks / Tools
   |                         |
   +---- Web dashboard ------+
                             |
                             v
                    API / Authentication
                             |
                             v
                  Tenant & Authorization Layer
                             |
                             v
                  Business Logic / Services
                    |       |        |
                    |       |        |
                  CRM   Workflow   Integration
                         Engine      Adapters
                    |       |        |
                    v       v        v
                 PostgreSQL  Queue  External APIs
                              |       |
                              |       +-- Calendar
                              |       +-- Stripe
                              |       +-- SMS
                              |       +-- Email
                              |
                              v
                       Background Workers
```

### 12.3 Architectural rules

-   Retell is not the system of record.
-   The backend is the authority for business state.
-   PostgreSQL stores internal records and provider references.
-   Background jobs handle asynchronous work. They are not the permanent
    business truth.
-   External provider events are verified before changing financial or
    appointment state.
-   Every workflow has durable state and traceability.
-   Tenant context must be validated before any tenant-owned data is
    accessed.

------------------------------------------------------------------------

## 13. MVP Definition

The MVP is delivered in four phases. `PRD-MVP.md` holds the detailed
requirements for each.

  Phase                           Delivers
  ------------------------------- ----------------------------------------
  1. Core                         AI answers calls; customers, leads,
                                  calls, appointments, tasks, dashboard,
                                  handoff
  2. Any business, own logins     Business accounts and roles,
                                  per-business settings, database-level
                                  tenant isolation
  3. Messaging and reports        SMS and email to customers; scheduled
                                  reports emailed to the business
  4. Invoices and payments        AI sends an invoice by SMS and email;
                                  booking confirmed after verified payment

### Later expansion

-   Outbound AI calls and campaigns.
-   WhatsApp messaging.
-   Public self-service sign-up.
-   More calendar, payment, email, and messaging providers.
-   Multi-location businesses.
-   Custom workflow builder.
-   Advanced AI quality analytics.
-   Integrations with industry systems after a separate compliance and
    scope review.
-   White-label options.
-   Subscription billing and usage-based platform pricing.

------------------------------------------------------------------------

## 14. Acceptance Criteria

The MVP is not complete merely because individual APIs work. End-to-end
workflows must pass.

### 14.1 Tenant isolation

-   A user from Business A cannot access Business B's customers, calls,
    appointments, payments, or integrations.
-   Tenant authorization is checked server-side.
-   Background jobs preserve tenant context.
-   Cross-tenant access attempts are denied and logged.

### 14.2 Inbound call

-   A configured Retell call event is accepted and validated.
-   The correct tenant and agent are identified.
-   A customer is matched or created safely.
-   Call metadata is persisted.
-   A transcript or summary is associated when available.
-   The call appears in the correct tenant's CRM.

### 14.3 Appointment booking

-   Availability is checked against the selected calendar provider.
-   Invalid or unavailable slots are rejected.
-   Concurrent attempts cannot create conflicting bookings.
-   Successful bookings are stored internally and in the provider
    calendar.
-   Failed or partial operations are recoverable.
-   Confirmation is sent only after the booking state is known.

### 14.4 Payment verification

-   A payment request is created for the correct business account.
-   The webhook signature is verified.
-   Duplicate webhook events do not duplicate payment records or
    fulfillment.
-   Payment status changes only from trusted provider data.
-   Failed and pending payments are represented accurately.

### 14.5 Messaging

-   Only eligible recipients receive messages.
-   Applicable opt-in, template, and messaging-window rules are
    followed.
-   Provider failures are recorded.
-   Retriable failures are retried safely.
-   Message status is visible in the CRM where provider events support
    it.

### 14.6 Customer timeline

-   Calls, leads, appointments, payments, invoices, messages, and tasks
    can be linked to the correct customer.
-   Events appear in chronological order.
-   The timeline does not expose another tenant's records.
-   Each event links to its underlying record when the user has
    permission.

------------------------------------------------------------------------

## 15. Risks and Mitigations

  -----------------------------------------------------------------------
  Risk                    Impact                  Mitigation
  ----------------------- ----------------------- -----------------------
  Stripe Connect          Payment architecture    Verify eligibility
  unavailable for         blocked                 before committing;
  platform country or                             evaluate compliant
  business structure                              alternatives

  Calendar race           Double bookings         Recheck availability,
  conditions                                      use
                                                  locking/constraints,
                                                  and reconcile provider
                                                  state

  Duplicate webhooks      Duplicate records or    Idempotent event
                          actions                 processing

  Retell tool retries     Duplicate bookings or   Idempotency keys and
                          payments                operation state

  AI provides incorrect   Customer trust and      Backend-confirmed
  confirmation            operational harm        responses only

  WhatsApp policy         Message delivery        Template and consent
  restrictions            failures                management

  Call recording          Legal and privacy       Consent and retention
  restrictions            exposure                controls by
                                                  jurisdiction

  Sensitive health data   Compliance and privacy  Data minimization,
  exposure                risk                    access controls, vendor
                                                  review, and required
                                                  agreements

  Provider outage         Workflow interruption   Durable queues,
                                                  retries, fallbacks, and
                                                  staff escalation

  Multi-tenant data       Severe security         Tenant-scoped
  leakage                 incident                authorization, testing,
                                                  and audit logging
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 16. Product Decisions Still Required

Decided:

  Decision                Outcome
  ----------------------- ------------------------------------------------
  Target market           Any business that takes customer calls
  First industries        Retail and home, law offices, other services;
                          healthcare later
  Target country          United States only
  Who logs in             Each business, with its own accounts
  Calendar provider       Google Calendar first
  Initial call scope      Inbound only; outbound later
  Payment provider        Stripe, through Stripe Connect. Each business
                          connects its own Stripe account; the platform's
                          Stripe account never holds a business's money
  Invoice scope           Final phase; the invoice is for the full price
                          of the service
  Email sender            The platform's own domain
  Email taken by voice    Spelled back by the AI, used once the caller
                          agrees
  Number setup            The business forwards its existing number
  Agent prompts           One general script, filled from settings
  WhatsApp                Later; SMS and email first
  Hosting and database    Vercel and Neon (PostgreSQL)
  Product name            CareDesk AI for now

Still open:

  Decision                Question
  ----------------------- ------------------------------------------------
  Company registration    Where the platform company is registered, which
                          decides whether Stripe can pay each business
                          into its own account. Not answered yet.
  SMS provider            Which provider, and how each business is
                          registered as a sender. To be researched.
  Email provider          Which provider. To be researched.
  Consent rules           What the agent must say about recording, and
                          what consent is stored for texts and emails
  Industry rules          What law offices need agreed; which vendors
                          sign the agreements healthcare needs
  Business model          Pricing per business, per minute, or both

These are deliberate open decisions, not assumed facts.

------------------------------------------------------------------------

## 17. Delivery Roadmap

### Phase 1 --- Core

-   Authentication, tenant model, and audit logging.
-   Retell integration: inbound calls, secure webhooks, custom tools.
-   Customers, leads, call history, transcripts, and summaries.
-   Appointments with one calendar provider, without double bookings.
-   Tasks, dashboard, and human handoff.

**Exit condition:** An inbound call creates a traceable customer
interaction, and an appointment where one is requested, in the correct
tenant.

### Phase 2 --- Any business, with its own logins

-   Business owner and staff accounts with role-based access.
-   Per-business settings, including industry and which features are
    switched on.
-   Tenant isolation enforced in the database as well as the service
    layer.
-   Urgent-call script and compliance rules that depend on the industry.

**Exit condition:** Two businesses in different industries each use
their own account, and neither can reach the other's data.

### Phase 3 --- Messaging and reports

-   Integrate one SMS provider and one email provider.
-   Send booking, cancellation, and rescheduling confirmations.
-   Email scheduled reports to each business's chosen recipients.
-   Record delivery status and surface failures as tasks.

**Exit condition:** Booking events trigger reliable, policy-compliant
messages, and each business receives its report on schedule.

### Phase 4 --- Invoices and payments

-   Confirm provider and country eligibility.
-   Connect each business's own payment account.
-   Let the AI agent send an invoice by SMS and email during a call.
-   Verify payment from provider events and confirm the booking.
-   Reconcile unpaid and expired invoices.

**Exit condition:** A caller receives an invoice, pays it, and the
booking is confirmed only after the provider confirms the payment.

### Phase 5 --- Pilot and improvement

-   Onboard a small number of pilot businesses.
-   Measure call, lead, booking, and payment workflows.
-   Review failed and escalated conversations.
-   Validate security, privacy, and provider agreements for each
    industry served.

**Exit condition:** Pilot businesses can use the platform for agreed
workflows with measurable reliability and support processes.

------------------------------------------------------------------------

## 18. Definition of Done

A feature is considered complete only when:

-   Its requirements and expected behavior are documented.
-   Backend authorization and tenant isolation are implemented.
-   Input validation and error handling are implemented.
-   Relevant database constraints and migrations exist.
-   Provider calls are handled safely.
-   Idempotency is implemented for side-effecting operations.
-   Logs and audit events are available where appropriate.
-   Unit and integration tests pass.
-   Relevant end-to-end tests pass.
-   Failure and retry behavior is tested.
-   UI states cover loading, success, empty, pending, and error
    conditions.
-   Documentation and operational instructions are updated.

------------------------------------------------------------------------

## 19. Final Product Direction

The product should be built as a **modular, multi-tenant business
operations platform with AI voice as a primary interface**.

The initial competitive advantage should not be the existence of an AI
phone agent alone. It should be the ability to connect conversations to
real operational outcomes:

-   A call becomes a lead.
-   A lead becomes an appointment.
-   An appointment can trigger a deposit request.
-   A verified payment updates the CRM.
-   A booking triggers the right customer notifications.
-   Every action is visible in one customer timeline.
-   Staff can intervene whenever automation is uncertain.

The first release should prove this complete loop with a small number of
pilot businesses in different industries.

**North-star principle: Automate the workflow, not just the
conversation.**

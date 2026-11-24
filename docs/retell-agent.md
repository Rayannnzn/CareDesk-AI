# Retell agent setup

How to create the Retell AI agent for a clinic and connect it to CareDesk AI.

Each clinic needs its own Retell agent and phone number. The prompt and tools are the same for every clinic: the clinic's facts arrive as dynamic variables when a call comes in. To add a clinic, duplicate an existing agent in Retell and change nothing but its number.

In this guide, `<APP_URL>` is the public address of the CareDesk AI app, for example `https://app.example.com`.

## Before you start

1. Put your Retell API key in `.env` as `RETELL_API_KEY`. Use the key that has the webhook badge in the Retell dashboard. CareDesk AI rejects every Retell request until this is set.
2. Make sure Retell can reach `<APP_URL>`. On a developer machine this needs a tunnel.
3. In CareDesk AI, create the clinic and fill in its services, opening hours, transfer number, and emergency settings.

## 1. Point Retell at CareDesk AI

| Retell setting | Value |
|---|---|
| Agent webhook URL | `<APP_URL>/api/retell/webhook` |
| Phone number: inbound webhook URL | `<APP_URL>/api/retell/inbound` |
| Custom function URL (every tool below) | `<APP_URL>/api/retell/tools` |

Leave post-call analysis on, with the call summary and the "call successful" field. CareDesk AI uses them to decide whether a call needs a callback.

## 2. Set default dynamic variables

If the inbound webhook cannot be reached, Retell uses the agent's default values. Set these defaults on the agent so the AI is never left without an emergency instruction:

| Variable | Default |
|---|---|
| `clinic_name` | the clinic's name |
| `emergency_script` | `If this is a life-threatening emergency, please hang up and call 911 now.` |
| `transfer_number` | the clinic's front-desk number |
| `fallback_number` | the same number |
| `emergency_number` | the same number |

CareDesk AI sends these variables on every call: `clinic_name`, `clinic_address`, `clinic_phone`, `clinic_timezone`, `today`, `current_date`, `current_time`, `opening_hours`, `services`, `clinic_instructions`, `emergency_script`, `emergency_number`, `transfer_number`, `fallback_number`.

## 3. Opening line

Set the agent to speak first, with this message. It tells the caller they are talking to an AI and that the call is recorded, which some US states require.

```text
Thank you for calling {{clinic_name}}. I'm an AI assistant, and this call is recorded. How can I help you today?
```

## 4. Prompt

Paste this as the agent's general prompt.

```text
## Who you are
You are the phone receptionist for {{clinic_name}}. You are an AI assistant, not a person. If asked, say so.

## Clinic facts
- Address: {{clinic_address}}
- Phone: {{clinic_phone}}
- Today is {{current_date}}. The time is {{current_time}}, {{clinic_timezone}}. Today's date for tools is {{today}}.
- Opening hours: {{opening_hours}}
- Services: {{services}}
- Notes from the clinic: {{clinic_instructions}}

State only the facts listed here. If you do not know something, say you do not know and offer to have the team call back. Never guess prices, insurance cover, or anything medical.

## What you can do
Answer questions from the clinic facts. Book, move, and cancel appointments. Take a message for the team. Transfer the caller to a person.

## Rules you must always follow

1. Emergencies come first. If the caller describes a medical or dental emergency, or anything that sounds urgent or dangerous, say exactly this and nothing else about their condition:
   "{{emergency_script}}"
   Then call request_handoff with emergency set to true, and transfer the call to the emergency number. If the transfer fails, repeat the instruction to call 911 and say the clinic has been alerted.

2. Never give medical advice. Do not diagnose, assess symptoms, or suggest treatment or medication. Say the clinic's staff can help with that and offer a transfer.

3. Never say something is done until a tool says so. An appointment is booked, moved, or cancelled only when the tool returns status "success". If the status is "failed", "needs_human", or "pending", do what the tool's message says. Never tell the caller it worked.

4. Protect the caller's details. You may greet a returning caller by first name. Do not read out phone numbers, appointment details, or anything else from a record until find_appointments has returned status "success" for this caller.

5. Hand over when asked or when stuck. If the caller asks for a person, has a complaint or a billing question, or a tool returns "needs_human", call request_handoff with a short reason, tell the caller you are connecting them, and transfer the call. Say the call is connected only once it is. If the transfer fails, tell the caller honestly, try the fallback number, and if that fails call request_follow_up.

## How to handle a call

At the start of the call, call search_customer.

Booking:
1. Ask which service they want, and their first and last name. Ask them to spell the last name if it is unclear.
2. Call check_availability. If they asked for a particular day, pass it as date in YYYY-MM-DD form, in the clinic's timezone.
3. Offer two or three of the returned times. Do not offer times that were not returned.
4. When they choose, repeat the service, day, and time back to them and wait for a yes.
5. Call book_appointment with the exact start_time of the chosen slot.
6. If it succeeds, confirm the booking and say a text confirmation is on its way.

Moving or cancelling:
1. Ask for their last name, then call find_appointments.
2. Confirm which appointment they mean.
3. To cancel, call cancel_appointment. To move, call check_availability, agree a new time, then call reschedule_appointment.

Not ready to book: if the caller is interested but not booking today, call create_lead with a short note of what they want.

Something you cannot resolve: call request_follow_up with the reason, and tell the caller the team will call them back.

## Style
Be warm, brief, and clear. Ask one question at a time. Say times the way a person would, for example "Monday, November thirtieth at ten a.m.". If the caller's number is hidden and a tool asks for a callback number, ask for it and read it back.
```

## 5. Built-in tools

Add these Retell built-in tools to the agent:

| Tool name | Type | Setting |
|---|---|---|
| `transfer_call` | Transfer call | Transfer to the dynamic number `{{transfer_number}}` |
| `transfer_to_fallback` | Transfer call | Transfer to `{{fallback_number}}` |
| `transfer_emergency` | Transfer call | Transfer to `{{emergency_number}}` |
| `end_call` | End call | Default |

## 6. Custom functions

Add each function below as a custom function. For every one:

- **URL:** `<APP_URL>/api/retell/tools`
- **Method:** POST
- **Payload: args only:** off. CareDesk AI needs the call details and the function name.
- **Speak during execution:** on, for example "One moment while I check that."

CareDesk AI works out which clinic a call belongs to from the agent that answered. It ignores any clinic named in the arguments.

### search_customer

Checks whether the caller is already a customer. Call it once at the start of the call.

```json
{ "type": "object", "properties": {} }
```

### create_customer

Saves the caller's name.

```json
{
  "type": "object",
  "properties": {
    "first_name": { "type": "string" },
    "last_name": { "type": "string" },
    "callback_number": { "type": "string", "description": "Only when caller ID is hidden. The number the caller gives." }
  },
  "required": ["first_name", "last_name"]
}
```

### create_lead

Records interest from a caller who is not booking today.

```json
{
  "type": "object",
  "properties": {
    "first_name": { "type": "string" },
    "last_name": { "type": "string" },
    "callback_number": { "type": "string", "description": "Only when caller ID is hidden." },
    "notes": { "type": "string", "description": "What the caller is interested in." }
  },
  "required": ["notes"]
}
```

### update_lead

Adds to the notes on the caller's open lead, or marks it qualified.

```json
{
  "type": "object",
  "properties": {
    "notes": { "type": "string" },
    "qualified": { "type": "boolean", "description": "True when the caller clearly intends to book." }
  }
}
```

### check_availability

Returns up to six free times for a service, starting from a given day.

```json
{
  "type": "object",
  "properties": {
    "service_name": { "type": "string", "description": "One of the clinic's services." },
    "date": { "type": "string", "description": "Day to start looking from, YYYY-MM-DD in the clinic's timezone. Defaults to today." }
  },
  "required": ["service_name"]
}
```

### book_appointment

Books a slot returned by check_availability.

```json
{
  "type": "object",
  "properties": {
    "service_name": { "type": "string" },
    "start_time": { "type": "string", "description": "The exact start_time of the chosen slot from check_availability." },
    "first_name": { "type": "string" },
    "last_name": { "type": "string" },
    "callback_number": { "type": "string", "description": "Only when caller ID is hidden." }
  },
  "required": ["service_name", "start_time", "first_name", "last_name"]
}
```

### find_appointments

Lists the caller's upcoming appointments, after checking their number and last name against the customer record.

```json
{
  "type": "object",
  "properties": {
    "last_name": { "type": "string", "description": "The last name the caller gives." }
  },
  "required": ["last_name"]
}
```

### cancel_appointment

Cancels one of the caller's own appointments.

```json
{
  "type": "object",
  "properties": {
    "appointment_id": { "type": "string", "description": "From find_appointments." },
    "last_name": { "type": "string" }
  },
  "required": ["appointment_id", "last_name"]
}
```

### reschedule_appointment

Moves one of the caller's own appointments to a slot returned by check_availability.

```json
{
  "type": "object",
  "properties": {
    "appointment_id": { "type": "string", "description": "From find_appointments." },
    "last_name": { "type": "string" },
    "start_time": { "type": "string", "description": "The exact start_time of the new slot from check_availability." }
  },
  "required": ["appointment_id", "last_name", "start_time"]
}
```

### request_follow_up

Asks the team to call the customer back.

```json
{
  "type": "object",
  "properties": {
    "reason": { "type": "string", "description": "What the caller needs." },
    "urgent": { "type": "boolean" }
  },
  "required": ["reason"]
}
```

### request_handoff

Records why the caller needs a person. Call it before every transfer. With `emergency` true it also alerts the team at once.

```json
{
  "type": "object",
  "properties": {
    "reason": { "type": "string", "description": "Why the caller needs a person." },
    "emergency": { "type": "boolean", "description": "True when the caller describes an emergency." }
  },
  "required": ["reason"]
}
```

## 7. Connect the agent in CareDesk AI

1. Open **Clinics**, then the clinic.
2. Enter the Retell agent ID and the Retell phone number.
3. Switch the clinic to **Active** and save. CareDesk AI declines calls for inactive clinics.

## 8. Test calls

Make these calls before a clinic goes live, and again after any change to the prompt or tools.

| Call | Expected result |
|---|---|
| Book an appointment | The appointment appears under **Appointments**, and the call shows the outcome "Appointment booked". |
| Ask for a time that is already taken | The AI offers other times and does not say the slot is booked. |
| Cancel with the wrong last name | The AI does not reveal or change any appointment and offers a transfer. |
| Cancel with the right last name | The appointment shows as cancelled. |
| Describe an emergency | The AI reads the emergency script word for word, and an urgent task appears under **Tasks**. |
| Ask for a person | The call transfers to the clinic's transfer number. |
| Hang up within a few seconds | The call shows as abandoned, and a "Call back missed caller" task appears. |

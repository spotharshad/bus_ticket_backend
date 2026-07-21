# Bus Ticket HHT - API Documentation
Base URL: http://localhost:5000/api

## Authentication
All endpoints except `/login` require Bearer token in header:
Authorization: Bearer <token>

---

## AUTH APIs

### POST /api/login
Login and get token.

Request:
{
  "username": "admin",
  "password": "admin123"
}

Response:
{
  "token": "eyJhbGci...",
  "username": "admin",
  "role": "admin",
  "name": "Admin User",
  "expiresIn": "8h"
}

Error:
{
  "error": "Invalid username or password"
}

---

### GET /api/me
Get current logged in user info.

Response:
{
  "id": 1,
  "username": "admin",
  "role": "admin",
  "name": "Admin User"
}

---

## DASHBOARD APIs

### GET /api/dashboard/summary
Get total revenue and ticket counts.

Response:
{
  "revenue": "655.00",
  "cash": "75.00",
  "card": "175.00",
  "upi": "155.00",
  "online": "160.00",  (this was missing from previous version)
  "tickets_sold": "11",
  "total_passengers": "22",
  "tickets_pending": "2",
  "tickets_failed": "2",
  "tickets_total": "15",
  "last_updated": "2026-06-26T10:00:00.000Z"
}

---

### GET /api/dashboard/monthly
Get monthly revenue and ticket data for charts.

Response:
[
  { "month": "Jun-26", "total_amount": "655", "total_tickets": "11" }
]

---

### GET /api/dashboard/today
Get today's revenue and tickets.

Response:
{
  "revenue": "0.00",
  "tickets_sold": "0"
}

---

### GET /api/dashboard/sales
Get daily, weekly, monthly sales + last 7 days chart.

Response:
{
  "daily":   { "revenue": "0.00",   "tickets": "0" },
  "weekly":  { "revenue": "655.00", "tickets": "11" },
  "monthly": { "revenue": "655.00", "tickets": "11" },
  "chart": [
    { "date": "2026-06-13", "revenue": "655.00", "tickets": "11" }
  ]
}

---

## TICKET APIs

### GET /api/tickets/recent?limit=10
Get most recent tickets.

Query params:
- limit (optional, default 10)

Response:
[
  {
    "id": 1,
    "ticket_no": "T001",
    "route": "Rajiv Chowk → Dwarka Sector 21",
    "from_station": "Rajiv Chowk Bus Terminal",
    "to_station": "Dwarka Sector 21",
    "amount": "35.00",
    "payment_method": "upi",
    "status": "paid",
    "passenger_count": 1,
    "created_at": "2026-06-13T00:00:00.000Z"
  }
]

---

### GET /api/tickets/all
Get all tickets with optional filters.

Query params:
- status         (paid / pending / failed)
- payment_method (cash / card / upi / online)
- from_date      (YYYY-MM-DD)
- to_date        (YYYY-MM-DD)

Example:
GET /api/tickets/all?status=paid&from_date=2026-06-01

Response:
[{ ...ticket }]

---

### GET /api/tickets/daily?date=2026-06-13
Get all tickets for a specific date with summary.

Query params:
- date (YYYY-MM-DD, default today)

Response:
{
  "date": "2026-06-13",
  "summary": {
    "revenue": "510.00",
    "cash": "75.00",
    "card": "175.00",
    "upi": "155.00",
    "online": "105.00",
    "total_tickets": "11"
  },
  "tickets": [{ ...ticket }]
}

---

### GET /api/tickets/hourly?date=2026-06-13
Get hourly breakdown for a specific date.

Query params:
- date (YYYY-MM-DD, default today)

Response:
[
  {
    "hour": "9",
    "total_tickets": "3",
    "total_revenue": "130.00"
  },
  {
    "hour": "14",
    "total_tickets": "5",
    "total_revenue": "225.00"
  }
]

---

### GET /api/tickets/:id
Get single ticket by ID.

Response:
{
  "id": 1,
  "ticket_no": "T001",
  "route": "Rajiv Chowk → Dwarka Sector 21",
  ...
}

Error:
{ "error": "Ticket not found" }

---

### POST /api/tickets
Create a new ticket.

Request:
{
  "ticket_no": "T016",
  "route": "Rajiv Chowk → Dwarka Sector 21",
  "from_station": "Rajiv Chowk Bus Terminal",
  "to_station": "Dwarka Sector 21",
  "amount": 35,
  "payment_method": "upi",
  "status": "paid",
  "passenger_count": 1
}

Response:
{
  "message": "Ticket created",
  "ticket": { ...ticket }
}

Errors:
{ "error": "Missing required fields" }
{ "error": "Ticket number already exists" }

---

### PUT /api/tickets/:id
Update ticket status, payment method or amount.

Request:
{
  "status": "paid",
  "payment_method": "cash",
  "amount": 40
}

Response:
{
  "message": "Ticket updated",
  "ticket": { ...ticket }
}

---

### DELETE /api/tickets/:id
Delete a ticket.

Response:
{ "message": "Ticket deleted" }

Error:
{ "error": "Ticket not found" }

---

## STATION APIs

### GET /api/stations
Get all bus stations.

Response:
[
  {
    "id": 1,
    "name": "Rajiv Chowk Bus Terminal",
    "route": "Multiple",
    "zone": 1
  }
]

---

### GET /api/stations/:id/summary
Get ticket and revenue summary for a station.

Response:
{
  "station": {
    "id": 1,
    "name": "Rajiv Chowk Bus Terminal",
    "route": "Multiple",
    "zone": 1
  },
  "summary": {
    "total_tickets": "3",
    "total_revenue": "150.00"
  }
}

---

### POST /api/stations
Add a new station.

Request:
{
  "name": "Nehru Place",
  "route": "Route 10",
  "zone": 2
}

Response:
{
  "message": "Station added",
  "station": { ...station }
}

---

## PENALTY APIs

### GET /api/penalties
Get all penalties with optional filter.

Query params:
- status (paid / unpaid)

Example:
GET /api/penalties?status=unpaid

Response:
[
  {
    "id": 1,
    "ticket_no": "T001",
    "passenger_name": "Rahul Sharma",
    "from_station": "Rajiv Chowk Bus Terminal",
    "to_station": "Dwarka Sector 21",
    "reason": "Travelling without ticket",
    "amount": "500.00",
    "status": "unpaid",
    "created_at": "2026-06-26T10:00:00.000Z"
  }
]

---

### GET /api/penalties/summary
Get penalty counts and amounts.

Response:
{
  "total": "5",
  "total_amount": "1550.00",
  "paid_count": "2",
  "unpaid_count": "3",
  "paid_amount": "750.00",
  "unpaid_amount": "800.00" (this was missing from previous version)
}

---

### POST /api/penalties
Add a new penalty.

Request:
{
  "ticket_no": "T006",
  "passenger_name": "Suresh Kumar",
  "from_station": "Connaught Place",
  "to_station": "Rohini Sector 18",
  "reason": "Travelling without ticket",
  "amount": 500
}

Response:
{
  "message": "Penalty added",
  "penalty": { ...penalty }
}

Error:
{ "error": "Missing required fields" }

---

### PUT /api/penalties/:id/pay
Mark a penalty as paid.

Response:
{
  "message": "Penalty marked as paid",
  "penalty": { ...penalty }
}

Error:
{ "error": "Penalty not found" }

---

### DELETE /api/penalties/:id
Delete a penalty record.

Response:
{ "message": "Penalty deleted" }

---

## USER APIs

### GET /api/users
Get all users (admin only).

Response:
[
  {
    "id": 1,
    "username": "admin",
    "role": "admin",
    "name": "Admin User",
    "created_at": "2026-06-13T00:00:00.000Z"
  }
]

---

### POST /api/users
Create a new user.

Request:
{
  "username": "operator2",
  "password": "pass123",
  "role": "operator",
  "name": "New Operator"
}

Response:
{
  "message": "User created",
  "user": {
    "id": 3,
    "username": "operator2",
    "role": "operator",
    "name": "New Operator"
  }
}

Errors:
{ "error": "Username and password required" }
{ "error": "Username already exists" }

---

### DELETE /api/users/:id
Delete a user.

Response:
{ "message": "User deleted" }

---

## ERROR CODES

| Code | Meaning                        |
|------|--------------------------------|
| 200  | Success                        |
| 201  | Created successfully           |
| 400  | Bad request / missing fields   |
| 401  | Unauthorized / token missing   |
| 404  | Record not found               |
| 500  | Server error                   |

---

## QUICK TEST URLS

After starting backend, test in browser
(will show 401 - which means API is working):

http://localhost:5000/api/dashboard/summary
http://localhost:5000/api/tickets/recent
http://localhost:5000/api/stations
http://localhost:5000/api/penalties
http://localhost:5000/api/users

---

## ALL ENDPOINTS SUMMARY

Method  | Endpoint                        | Description
--------|----------------------------------|---------------------------
POST    | /api/login                      | Login
GET     | /api/me                         | Current user
GET     | /api/dashboard/summary          | Revenue totals
GET     | /api/dashboard/monthly          | Monthly chart data
GET     | /api/dashboard/today            | Today summary
GET     | /api/dashboard/sales            | Daily/weekly/monthly sales
GET     | /api/tickets/recent             | Recent tickets
GET     | /api/tickets/all                | All tickets with filters
GET     | /api/tickets/daily              | Daily report
GET     | /api/tickets/hourly             | Hourly report
GET     | /api/tickets/:id                | Single ticket
POST    | /api/tickets                    | Create ticket
PUT     | /api/tickets/:id                | Update ticket
DELETE  | /api/tickets/:id                | Delete ticket
GET     | /api/stations                   | All stations
GET     | /api/stations/:id/summary       | Station summary
POST    | /api/stations                   | Add station
GET     | /api/penalties                  | All penalties
GET     | /api/penalties/summary          | Penalty summary
POST    | /api/penalties                  | Add penalty
PUT     | /api/penalties/:id/pay          | Mark penalty paid
DELETE  | /api/penalties/:id              | Delete penalty
GET     | /api/users                      | All users
POST    | /api/users                      | Create user
DELETE  | /api/users/:id                  | Delete user
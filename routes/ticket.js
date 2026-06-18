const express = require('express')
const router = express.Router()
const fs = require('fs')
const path = require('path')
const auth = require('../middleware/auth')

const ticketsPath = path.join(__dirname, '../data/tickets.json')

// GET RECENT TICKETS
router.get('/tickets/recent', auth, (req, res) => {
  const tickets = JSON.parse(fs.readFileSync(ticketsPath))
  res.json(tickets.slice(-10).reverse())
})

// ADD NEW TICKET
router.post('/tickets', auth, (req, res) => {
  const tickets = JSON.parse(fs.readFileSync(ticketsPath))
  const newTicket = {
    id: `T${String(tickets.length + 1).padStart(3, '0')}`,
    ...req.body,
    created_at: new Date().toISOString().split('T')[0]
  }
  tickets.push(newTicket)
  fs.writeFileSync(ticketsPath, JSON.stringify(tickets, null, 2))
  res.json({ message: 'Ticket added', ticket: newTicket })
})

module.exports = router
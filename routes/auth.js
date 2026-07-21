const express = require('express')
const router = express.Router()
const jwt = require('jsonwebtoken')
const pool = require('../db')
require('dotenv').config()

router.post('/login', async (req, res) => {
  const { username, password } = req.body

  try {
    const result = await pool.query(
      'SELECT * FROM users WHERE username = $1 AND password = $2',
      [username, password]
    )
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' })
    }
    const user = result.rows[0]
    const token = jwt.sign(
      { id: user.id, username: user.username },
      process.env.JWT_SECRET || 'secret123',
      { expiresIn: '8h' }
    )
    res.json({ token, username: user.username })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

router.post('/register', async (req, res) => {
  const { username, password, name } = req.body;

  try {
    // Validate input
    if (!username || !password || !name) {
      return res.status(400).json({
        error: 'Username, password and name are required'
      });
    }

    // Check if username already exists
    const existingUser = await pool.query(
      'SELECT * FROM users WHERE username = $1',
      [username]
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({
        error: 'Username already exists'
      });
    }

    // Insert new user
    const result = await pool.query(
      `INSERT INTO users (username, password, role, name)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, role, name, created_at`,
      [username, password, 'operator', name]
    );

    res.status(201).json({
      message: 'User registered successfully',
      user: result.rows[0]
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: 'Server error'
    });
  }
});

module.exports = router
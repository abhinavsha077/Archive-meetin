# Flask Login API

A simple Flask-based login API with user registration, authentication, and session management.

## Features

- User registration with password hashing
- User login and session management
- Protected routes with login required
- Profile endpoint to retrieve user information
- Health check endpoint

## Endpoints

- `POST /register` - Register a new user
- `POST /login` - Login with username and password
- `POST /logout` - Logout current user
- `GET /profile` - Get current user profile (requires login)
- `GET /health` - Health check endpoint

## Installation

1. Create a virtual environment:
```bash
python -m venv venv
```

2. Activate the virtual environment:
- On Windows: `venv\Scripts\activate`
- On macOS/Linux: `source venv/bin/activate`

3. Install dependencies:
```bash
pip install -r requirements.txt
```

4. Set up environment variables by copying `.env.example` to `.env` and updating values as needed.

5. Run the application:
```bash
python app.py
```

## Usage Examples

### Register a new user
```bash
curl -X POST http://localhost:5000/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser",
    "email": "test@example.com",
    "password": "password123"
  }'
```

### Login
```bash
curl -X POST http://localhost:5000/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser",
    "password": "password123"
  }'
```

### Get profile (requires authentication)
```bash
curl -X GET http://localhost:5000/profile \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

## Security

- Passwords are hashed using bcrypt
- Session management with Flask-Login
- SQL injection protection through SQLAlchemy ORM
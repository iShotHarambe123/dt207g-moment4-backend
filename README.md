# Authentication Web Service - JWT-baserad autentisering

En säker webbtjänst för användarautentisering med JWT-tokens, registrering och inloggning. Byggt med Node.js, Express och SQLite med bcrypt för lösenordskryptering. [Länk](https://dt207g-moment4-backend-w92d.onrender.com)

## Funktionalitet

- **Användarregistrering** - Skapa nya användarkonton med krypterade lösenord
- **Säker inloggning** - Autentisering med JWT-tokens
- **Lösenordskryptering** - bcrypt för säker lösenordshantering
- **Skyddade resurser** - JWT-middleware för autentisering
- **Sessionshantering** - 24-timmars JWT-tokens

## Teknisk stack

- **Backend**: Node.js med Express framework
- **Databas**: SQLite med användar- och profiltabeller
- **Autentisering**: JWT (JSON Web Tokens)
- **Lösenordskryptering**: bcrypt med salt rounds
- **CORS**: Aktiverat för cross-origin requests

## Databasstruktur

### Användartabell

```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    full_name TEXT,
    account_created DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### Profiltabell

```sql
CREATE TABLE user_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    bio TEXT,
    location TEXT,
    website TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
);
```

## API Endpoints

### Base URL

```
http://localhost:3000
```

### Publika endpoints

| Metod | Endpoint        | Beskrivning                       |
| ----- | --------------- | --------------------------------- |
| GET   | `/`             | API-information och dokumentation |
| POST  | `/api/register` | Registrera ny användare           |
| POST  | `/api/login`    | Logga in användare                |

### Skyddade endpoints (kräver JWT)

| Metod | Endpoint             | Beskrivning                 |
| ----- | -------------------- | --------------------------- |
| GET   | `/api/profile`       | Hämta egen användarprofil   |
| GET   | `/api/users`         | Hämta alla användare        |
| GET   | `/api/user-profiles` | Hämta alla användarprofiler |
| POST  | `/api/user-profiles` | Skapa ny användarprofil     |

## Användning

### Registrera användare

```bash
POST http://localhost:3000/api/register
Content-Type: application/json

{
  "username": "testuser",
  "email": "test@example.com",
  "password": "säkertlösenord123",
  "full_name": "Test Användare"
}
```

### Logga in

```bash
POST http://localhost:3000/api/login
Content-Type: application/json

{
  "username": "testuser",
  "password": "säkertlösenord123"
}
```

**Svar:**

```json
{
  "message": "Inloggning lyckades",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "username": "testuser",
    "email": "test@example.com",
    "full_name": "Test Användare"
  }
}
```

### Åtkomst till skyddade resurser

```bash
GET http://localhost:3000/api/profile
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### Skapa användarprofil

```bash
POST http://localhost:3000/api/user-profiles
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Content-Type: application/json

{
  "bio": "Jag är en utvecklare som älskar att koda",
  "location": "Stockholm, Sverige",
  "website": "https://example.com"
}
```

## Säkerhetsfunktioner

### Lösenordskryptering

- **bcrypt** med 10 salt rounds
- Lösenord hashas innan lagring i databas
- Inga lösenord lagras i klartext

### JWT-tokens

- **24-timmars giltighetstid**
- Signerade med säker JWT_SECRET
- Innehåller användar-ID, användarnamn och e-post
- Automatisk validering på skyddade routes

### Validering

- **Lösenordslängd**: Minimum 6 tecken
- **Unika fält**: Användarnamn och e-post måste vara unika
- **Obligatoriska fält**: Användarnamn, e-post och lösenord krävs

## Miljövariabler (.env)

```env
JWT_SECRET=din-super-säkra-jwt-nyckel-här
PORT=3000
DB_PATH=./database.db
```

## Dependencies

```json
{
  "express": "^4.18.2",
  "bcryptjs": "^2.4.3",
  "jsonwebtoken": "^9.0.2",
  "sqlite3": "^5.1.6",
  "cors": "^2.8.5",
  "dotenv": "^16.3.1"
}
```

## JWT Middleware

```javascript
function autentiseraToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      error: "Token saknas",
      message: "Du måste vara inloggad för att komma åt denna resurs",
    });
  }

  jwt.verify(token, jwtSecret, (err, anvandare) => {
    if (err) {
      return res.status(403).json({
        error: "Ogiltig token",
        message: "Din session har gått ut eller token är ogiltig",
      });
    }
    req.user = anvandare;
    next();
  });
}
```

## Felhantering

API:et returnerar strukturerade felmeddelanden:

```json
{
  "error": "Användare finns redan",
  "message": "Användarnamn eller e-post är redan registrerad"
}
```

### HTTP-statuskoder

- **200**: Framgångsrik operation
- **201**: Resurs skapad
- **400**: Felaktig förfrågan/validering
- **401**: Obehörig (token saknas)
- **403**: Förbjuden (ogiltig token)
- **404**: Resurs hittades inte
- **409**: Konflikt (användare finns redan)
- **500**: Serverfel

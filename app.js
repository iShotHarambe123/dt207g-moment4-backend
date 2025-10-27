const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
require('dotenv').config();

// Skapar expressapp
const app = express();
const port = process.env.PORT || 3000;
const jwtSecret = process.env.JWT_SECRET;

// Middleware
app.use(express.json());
app.use(cors());

// Databas-setup för användarkonton
const databas = new sqlite3.Database(process.env.DB_PATH || './database.db', (err) => {
    if (err) {
        console.error('Kunde inte öppna databasen:', err.message);
    } else {
        console.log('Ansluten till SQLite-databasen för användare');
        initieraDatabas();
    }
});

// Skapar tabeller för användare och profiler
function initieraDatabas() {
    // Huvudtabell för användarkonton
    databas.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        full_name TEXT,
        account_created DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // användarprofiler
    databas.run(`CREATE TABLE IF NOT EXISTS user_profiles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        bio TEXT,
        location TEXT,
        website TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
    )`);
}

// Middleware för att kolla JWT-tokens
function autentiseraToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({
            error: 'Token saknas',
            message: 'Du måste vara inloggad för att komma åt denna resurs'
        });
    }

    jwt.verify(token, jwtSecret, (err, anvandare) => {
        if (err) {
            console.log('Ogiltig token försök:', err.message);
            return res.status(403).json({
                error: 'Ogiltig token',
                message: 'Din session har gått ut eller token är ogiltig'
            });
        }
        req.user = anvandare; // Sparar användarinfo för senare användning
        next();
    });
}

// Routes
app.get('/', (req, res) => {
    res.json({
        message: 'Authentication Web Service API',
        version: '1.0.0',
        endpoints: {
            register: 'POST /api/register',
            login: 'POST /api/login',
            profile: 'GET /api/profile (requires auth)',
            users: 'GET /api/users (requires auth)'
        }
    });
});

// Registrera ny användare
app.post('/api/register', async (req, res) => {
    try {
        const { username, email, password, full_name } = req.body;
        console.log('Försöker registrera ny användare:', username);

        //  validering
        if (!username || !email || !password) {
            return res.status(400).json({
                error: 'Saknade fält',
                message: 'Användarnamn, e-post och lösenord måste fyllas i'
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                error: 'För kort lösenord',
                message: 'Lösenordet måste vara minst 6 tecken långt'
            });
        }

        // Kollar om användaren redan finns
        const befintligAnvandare = await new Promise((resolve, reject) => {
            databas.get(
                `SELECT id FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)`,
                [username, email],
                (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                }
            );
        });

        if (befintligAnvandare) {
            console.log('Användare finns redan:', username);
            return res.status(409).json({
                error: 'Användare finns redan',
                message: 'Användarnamn eller e-post är redan registrerad'
            });
        }

        // Hashar lösenordet
        const saltRounds = 10;
        const hashatLosenord = await bcrypt.hash(password, saltRounds);

        // Sparar användaren i databasen
        databas.run(
            `INSERT INTO users (username, email, password, full_name) VALUES (?, ?, ?, ?)`,
            [username, email, hashatLosenord, full_name || null],
            function (err) {
                if (err) {
                    console.error('Databasfel vid registrering:', err);
                    if (err.message.includes('UNIQUE constraint failed')) {
                        return res.status(409).json({
                            error: 'Användare finns redan',
                            message: 'Användarnamn eller e-post är redan registrerad'
                        });
                    }
                    return res.status(500).json({
                        error: 'Databasfel',
                        message: 'Kunde inte skapa användarkonto'
                    });
                }

                console.log('Ny användare registrerad med ID:', this.lastID);
                res.status(201).json({
                    message: 'Användare registrerad framgångsrikt',
                    user: {
                        id: this.lastID,
                        username,
                        email,
                        full_name: full_name || null
                    }
                });
            }
        );
    } catch (error) {
        res.status(500).json({
            error: 'Serverfel',
            message: 'Ett oväntat fel inträffade'
        });
    }
});

// Logga in användare
app.post('/api/login', (req, res) => {
    try {
        const { username, password } = req.body;
        console.log('Inloggningsförsök för:', username);

        if (!username || !password) {
            return res.status(400).json({
                error: 'Saknade uppgifter',
                message: 'Användarnamn och lösenord måste fyllas i'
            });
        }

        // Söker användare
        databas.get(
            `SELECT * FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)`,
            [username, username],
            async (err, anvandare) => {
                if (err) {
                    console.error('Databasfel vid inloggning:', err);
                    return res.status(500).json({
                        error: 'Databasfel',
                        message: 'Kunde inte autentisera användare'
                    });
                }

                if (!anvandare) {
                    console.log('Användare hittades inte:', username);
                    return res.status(401).json({
                        error: 'Felaktiga uppgifter',
                        message: 'Användarnamn eller lösenord är felaktigt'
                    });
                }

                // Jämför lösenord med hashat lösenord i databasen
                const giltigtLosenord = await bcrypt.compare(password, anvandare.password);
                if (!giltigtLosenord) {
                    console.log('Felaktigt lösenord för:', username);
                    return res.status(401).json({
                        error: 'Felaktiga uppgifter',
                        message: 'Användarnamn eller lösenord är felaktigt'
                    });
                }

                // Skapar JWT-token för sessionshantering
                const token = jwt.sign(
                    {
                        id: anvandare.id,
                        username: anvandare.username,
                        email: anvandare.email
                    },
                    jwtSecret,
                    { expiresIn: '24h' } // Token gäller i 24 timmar
                );

                console.log('Framgångsrik inloggning för:', anvandare.username);
                res.json({
                    message: 'Inloggning lyckades',
                    token,
                    user: {
                        id: anvandare.id,
                        username: anvandare.username,
                        email: anvandare.email,
                        full_name: anvandare.full_name,
                        account_created: anvandare.account_created
                    }
                });
            }
        );
    } catch (error) {
        res.status(500).json({
            error: 'Serverfel',
            message: 'Ett oväntat fel inträffade'
        });
    }
});

// Skyddade rutter
app.get('/api/profile', autentiseraToken, (req, res) => {
    console.log('Hämtar profil för användare:', req.user.username);

    databas.get(
        `SELECT id, username, email, full_name, account_created FROM users WHERE id = ?`,
        [req.user.id],
        (err, anvandare) => {
            if (err) {
                console.error('Databasfel vid profilhämtning:', err);
                return res.status(500).json({
                    error: 'Databasfel',
                    message: 'Kunde inte hämta användarprofil'
                });
            }

            if (!anvandare) {
                return res.status(404).json({
                    error: 'Användare hittades inte',
                    message: 'Användarprofil hittades inte'
                });
            }

            res.json({
                message: 'Profil hämtad framgångsrikt',
                user: anvandare
            });
        }
    );
});

app.get('/api/users', autentiseraToken, (req, res) => {
    console.log('Hämtar alla användare för:', req.user.username);

    databas.all(
        `SELECT id, username, email, full_name, account_created FROM users ORDER BY account_created DESC`,
        [],
        (err, anvandare) => {
            if (err) {
                console.error('Databasfel vid användarlistning:', err);
                return res.status(500).json({
                    error: 'Databasfel',
                    message: 'Kunde inte hämta användare'
                });
            }

            console.log(`Returnerar ${anvandare.length} användare`);
            res.json({
                message: 'Användare hämtade framgångsrikt',
                count: anvandare.length,
                users: anvandare
            });
        }
    );
});

app.get('/api/user-profiles', autentiseraToken, (req, res) => {
    databas.all(
        `SELECT up.*, u.username, u.email 
         FROM user_profiles up 
         JOIN users u ON up.user_id = u.id 
         ORDER BY up.created_at DESC`,
        [],
        (err, profiles) => {
            if (err) {
                return res.status(500).json({
                    error: 'Databasfel',
                    message: 'Kunde inte hämta användarprofiler'
                });
            }

            res.json({
                message: 'Användarprofiler hämtade framgångsrikt',
                count: profiles.length,
                profiles
            });
        }
    );
});

app.post('/api/user-profiles', autentiseraToken, (req, res) => {
    const { bio, location, website } = req.body;

    databas.run(
        `INSERT INTO user_profiles (user_id, bio, location, website) VALUES (?, ?, ?, ?)`,
        [req.user.id, bio || null, location || null, website || null],
        function (err) {
            if (err) {
                return res.status(500).json({
                    error: 'Databasfel',
                    message: 'Kunde inte skapa användarprofil'
                });
            }

            res.status(201).json({
                message: 'Användarprofil skapad framgångsrikt',
                profile: {
                    id: this.lastID,
                    user_id: req.user.id,
                    bio: bio || null,
                    location: location || null,
                    website: website || null
                }
            });
        }
    );
});

// Felhantering
app.use('*', (req, res) => {
    res.status(404).json({
        error: 'Rutt hittades inte',
        message: 'Den begärda endpoint:en existerar inte'
    });
});

// Startar autentiseringsservern
app.listen(port, () => {
    console.log(`Autentiseringswebbtjänst körs på port ${port}`);
    console.log(`API-dokumentation finns på http://localhost:${port}`);
    console.log('JWT-baserad autentisering aktiverad');
    console.log('Tryck Ctrl+C för att stoppa servern');
});

// Stänger ner servern
process.on('SIGINT', () => {
    console.log('\nStänger ner autentiseringsservern...');
    databas.close((err) => {
        if (err) {
            console.error('Fel vid stängning av databas:', err.message);
        } else {
            console.log('Databasanslutning stängd');
        }
        process.exit(0);
    });
});
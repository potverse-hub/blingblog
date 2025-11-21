# Anime Themes Rating Website

A full-stack web application for searching, viewing, and rating anime openings and endings using the AnimeThemes API.

## Features

- 🔍 **Search Functionality**: Search for anime openings and endings
- 🎠 **Carousel**: Moving carousel of currently ongoing anime themes on the home page
- ⭐ **Rating System**: Rate themes from 1-10 (requires authentication)
- 💾 **Persistent Storage**: All ratings are saved in SQLite database (restart-safe)
- 🔐 **Authentication**: Login/Register system to prevent multiple ratings and artificial inflation
- 🏆 **Leaderboard**: Top-rated openings/endings displayed on the home page
- 📱 **Responsive Design**: Works seamlessly on both mobile and desktop devices

## Tech Stack

### Frontend
- Next.js 14 (React framework)
- TypeScript
- Tailwind CSS
- Swiper.js (for carousel)
- Axios (for API calls)

### Backend
- Node.js with Express
- SQLite (better-sqlite3) for persistent storage
- JWT for authentication
- bcryptjs for password hashing

## Installation

1. **Install root dependencies:**
```bash
npm install
```

2. **Install backend dependencies:**
```bash
cd backend
npm install
```

3. **Install frontend dependencies:**
```bash
cd frontend
npm install
```

4. **Set up environment variables:**

Create `backend/.env`:
```
PORT=3001
JWT_SECRET=your-secret-key-change-in-production
```

The frontend `.env.local` is already configured with the default API URL.

## Running the Application

### Development Mode

From the root directory, run:
```bash
npm run dev
```

This will start both the backend (port 3001) and frontend (port 3000) concurrently.

### Production Mode

1. **Build the frontend:**
```bash
cd frontend
npm run build
```

2. **Start the backend:**
```bash
cd backend
npm start
```

3. **Start the frontend:**
```bash
cd frontend
npm start
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register a new user
- `POST /api/auth/login` - Login user

### Ratings
- `POST /api/ratings` - Submit/update a rating (requires auth)
- `GET /api/ratings/theme/:themeId` - Get average rating for a theme
- `GET /api/ratings/user/:themeId` - Get user's rating for a theme (requires auth)
- `GET /api/leaderboard` - Get top-rated themes

## Database Schema

The application uses SQLite with the following tables:

- **users**: Stores user accounts (id, username, email, password)
- **ratings**: Stores theme ratings (id, user_id, theme_id, rating, timestamps)
  - Unique constraint on (user_id, theme_id) prevents duplicate ratings

## Project Structure

```
.
├── backend/
│   ├── server.js          # Express server
│   ├── database.db        # SQLite database (created automatically)
│   └── package.json
├── frontend/
│   ├── app/               # Next.js app directory
│   │   ├── page.tsx       # Home page
│   │   ├── theme/[id]/    # Theme detail page
│   │   └── layout.tsx
│   ├── components/        # React components
│   │   ├── Navbar.tsx
│   │   ├── Carousel.tsx
│   │   ├── Leaderboard.tsx
│   │   ├── SearchBar.tsx
│   │   ├── ThemeCard.tsx
│   │   ├── RatingStars.tsx
│   │   ├── LoginModal.tsx
│   │   └── RegisterModal.tsx
│   ├── contexts/
│   │   └── AuthContext.tsx
│   └── package.json
└── package.json           # Root package.json with scripts
```

## Usage

1. **Register/Login**: Click the "Register" or "Login" button in the navbar
2. **Search**: Use the search bar to find anime themes
3. **Browse**: View ongoing anime themes in the carousel
4. **Rate**: Click on a theme card or search result to view details and rate it
5. **Leaderboard**: Check the top-rated themes on the home page

## Notes

- The database file (`backend/database.db`) is created automatically on first run
- All ratings are persistent and survive server restarts
- Each user can only rate each theme once (updates existing rating if changed)
- The application uses the AnimeThemes API (https://api.animethemes.moe) for theme data


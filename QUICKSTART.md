# Quick Start Guide

## Prerequisites
- Node.js (v18 or higher)
- npm or yarn

## Installation Steps

1. **Install root dependencies:**
```bash
npm install
```

2. **Install backend dependencies:**
```bash
cd backend
npm install
cd ..
```

3. **Install frontend dependencies:**
```bash
cd frontend
npm install
cd ..
```

4. **Set up backend environment (optional):**
Create `backend/.env` file:
```
PORT=3001
JWT_SECRET=your-secret-key-change-in-production
```

If you don't create this file, defaults will be used.

## Running the Application

### Development Mode (Recommended)

From the root directory:
```bash
npm run dev
```

This will start:
- Backend server on http://localhost:3001
- Frontend server on http://localhost:3000

Open your browser to http://localhost:3000

### Manual Start (Alternative)

**Terminal 1 - Backend:**
```bash
cd backend
npm run dev
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev
```

## First Time Setup

1. Open http://localhost:3000 in your browser
2. Click "Register" to create an account
3. Fill in username, email, and password (min 6 characters)
4. You'll be automatically logged in
5. Start searching and rating anime themes!

## Features to Try

- **Search**: Use the search bar to find anime openings/endings
- **Carousel**: Browse currently airing anime themes on the home page
- **Rate**: Click on any theme to view details and rate it (1-10)
- **Leaderboard**: See top-rated themes on the home page
- **Mobile**: Resize your browser or test on mobile - it's fully responsive!

## Troubleshooting

**Port already in use:**
- Change PORT in `backend/.env` or kill the process using the port

**Database errors:**
- Delete `backend/database.db` and restart the server (will recreate database)

**API errors:**
- Make sure both frontend and backend are running
- Check browser console for errors
- Verify `NEXT_PUBLIC_API_URL` in `frontend/.env.local` matches backend port

## Production Build

1. Build frontend:
```bash
cd frontend
npm run build
```

2. Start backend:
```bash
cd backend
npm start
```

3. Start frontend:
```bash
cd frontend
npm start
```


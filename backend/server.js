const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const path = require('path');
const axios = require('axios');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Initialize database
const dbPath = path.join(__dirname, 'database.db');
const db = new Database(dbPath);

// Enable CORS
app.use(cors());
app.use(express.json());

// Initialize database tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS ratings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    theme_id INTEGER NOT NULL,
    rating REAL NOT NULL CHECK(rating >= 0 AND rating <= 10),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, theme_id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_ratings_theme_id ON ratings(theme_id);
  CREATE INDEX IF NOT EXISTS idx_ratings_user_id ON ratings(user_id);

  CREATE TABLE IF NOT EXISTS carousel_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    season TEXT NOT NULL,
    year INTEGER NOT NULL,
    data TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    UNIQUE(season, year)
  );

  CREATE TABLE IF NOT EXISTS leaderboard_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data TEXT NOT NULL,
    timestamp INTEGER NOT NULL
  );
`);

// Check if the ratings table has the correct constraint and migrate if needed
// SQLite doesn't support ALTER TABLE for CHECK constraints, so we need to recreate the table
try {
  const schemaCheck = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='ratings'");
  const schema = schemaCheck.get();
  if (schema && schema.sql) {
    console.log('Ratings table schema:', schema.sql);
    // Check if constraint allows 0-10 (including 0.5)
    const hasCorrectConstraint = schema.sql.includes('CHECK(rating >= 0 AND rating <= 10)') || 
                                   schema.sql.includes('CHECK(rating>=0 AND rating<=10)') ||
                                   schema.sql.includes('CHECK (rating >= 0 AND rating <= 10)');
    
    if (!hasCorrectConstraint) {
      console.log('Migrating ratings table to fix CHECK constraint...');
      
      // Start a transaction
      const transaction = db.transaction(() => {
        // Create new table with correct constraint
        db.exec(`
          CREATE TABLE ratings_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            theme_id INTEGER NOT NULL,
            rating REAL NOT NULL CHECK(rating >= 0 AND rating <= 10),
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, theme_id),
            FOREIGN KEY (user_id) REFERENCES users(id)
          );
        `);
        
        // Copy all data from old table to new table
        db.exec(`
          INSERT INTO ratings_new (id, user_id, theme_id, rating, created_at, updated_at)
          SELECT id, user_id, theme_id, rating, created_at, updated_at
          FROM ratings;
        `);
        
        // Drop old table
        db.exec('DROP TABLE ratings;');
        
        // Rename new table to original name
        db.exec('ALTER TABLE ratings_new RENAME TO ratings;');
        
        // Recreate indexes
        db.exec(`
          CREATE INDEX IF NOT EXISTS idx_ratings_theme_id ON ratings(theme_id);
          CREATE INDEX IF NOT EXISTS idx_ratings_user_id ON ratings(user_id);
        `);
      });
      
      transaction();
      console.log('Ratings table migration completed successfully!');
    }
  }
} catch (error) {
  console.error('Error checking/migrating ratings table schema:', error);
  // If migration fails, continue anyway - the app will still work but may have constraint issues
}

// Middleware to verify JWT token
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
};

// Auth routes
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    try {
      const stmt = db.prepare('INSERT INTO users (username, email, password) VALUES (?, ?, ?)');
      const result = stmt.run(username, email, hashedPassword);

      const token = jwt.sign(
        { id: result.lastInsertRowid, username, email },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      res.status(201).json({ token, user: { id: result.lastInsertRowid, username, email } });
    } catch (err) {
      if (err.message.includes('UNIQUE constraint')) {
        return res.status(400).json({ error: 'Username or email already exists' });
      }
      throw err;
    }
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const stmt = db.prepare('SELECT * FROM users WHERE username = ? OR email = ?');
    const user = stmt.get(username, username);

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, email: user.email },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Rating routes
app.post('/api/ratings', authenticateToken, (req, res) => {
  try {
    const { themeId, rating } = req.body;
    const userId = req.user?.id;
    
    // Validate userId exists
    if (!userId) {
      console.error('No userId found in request:', { user: req.user, body: req.body });
      return res.status(401).json({ error: 'Authentication required. Please log in again.' });
    }

    // Validate themeId
    if (themeId === undefined || themeId === null || themeId === '') {
      return res.status(400).json({ error: 'Valid themeId is required' });
    }

    // Validate rating - explicitly allow 0 and 0.5
    // Convert to number if it's a string
    const ratingNum = typeof rating === 'string' ? parseFloat(rating) : rating;
    
    // Log for debugging
    console.log('Rating validation:', { 
      rating, 
      ratingNum, 
      type: typeof rating, 
      typeNum: typeof ratingNum,
      isNaN: isNaN(ratingNum),
      isFinite: isFinite(ratingNum)
    });
    
    // Allow 0, but check for invalid values
    // Special handling for 0 - it's a valid number but falsy
    if (ratingNum === undefined || ratingNum === null) {
      return res.status(400).json({ error: `Rating is required. Received: ${rating} (type: ${typeof rating})` });
    }
    
    // Check if it's a valid number (0 is valid!)
    if (typeof ratingNum !== 'number' || isNaN(ratingNum) || !isFinite(ratingNum)) {
      return res.status(400).json({ error: `Invalid rating value. Received: ${rating} (type: ${typeof rating}), parsed: ${ratingNum}` });
    }
    
    // Check bounds (0 is explicitly allowed)
    if (ratingNum < 0 || ratingNum > 10) {
      return res.status(400).json({ error: `Rating must be between 0 and 10. Received: ${ratingNum}` });
    }
    
    // Round to nearest 0.5
    const roundedRating = Math.round(ratingNum * 2) / 2;
    
    // Ensure we have a valid number (handle potential NaN or Infinity)
    if (!isFinite(roundedRating) || isNaN(roundedRating)) {
      return res.status(400).json({ error: 'Invalid rating value' });
    }
    
    // Ensure rounded rating is still within bounds (0 is explicitly valid!)
    // Use Number() to ensure we have a proper number type
    const finalRating = Number(roundedRating);
    if (finalRating < 0 || finalRating > 10) {
      return res.status(400).json({ error: `Rating must be between 0 and 10, got: ${finalRating}` });
    }

    // Ensure userId and themeId are integers
    const userIdInt = parseInt(userId);
    const themeIdInt = parseInt(themeId);
    
    if (isNaN(userIdInt) || isNaN(themeIdInt)) {
      return res.status(400).json({ error: 'Invalid userId or themeId' });
    }

    // If rating is less than 0.5, delete the rating instead of saving it
    if (finalRating < 0.5) {
      try {
        const deleteStmt = db.prepare('DELETE FROM ratings WHERE user_id = ? AND theme_id = ?');
        const result = deleteStmt.run(userIdInt, themeIdInt);
        
        console.log('Deleted rating:', { userIdInt, themeIdInt, changes: result.changes });
        
        if (result.changes > 0) {
          return res.json({ message: 'Rating removed successfully', deleted: true });
        } else {
          return res.json({ message: 'No rating found to remove', deleted: false });
        }
      } catch (deleteError) {
        console.error('Delete rating error:', deleteError);
        return res.status(500).json({ error: 'Failed to remove rating', details: deleteError.message });
      }
    }

    // For ratings >= 0.5, insert or update
    const stmt = db.prepare(`
      INSERT INTO ratings (user_id, theme_id, rating, updated_at)
      VALUES (?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id, theme_id) DO UPDATE SET
        rating = excluded.rating,
        updated_at = CURRENT_TIMESTAMP
    `);

    try {
      // Use the finalRating we already validated above
      // Round to 1 decimal place to avoid floating point issues
      const ratingValue = Math.round(finalRating * 10) / 10;
      
      // Ensure ratingValue is a valid number
      if (isNaN(ratingValue) || !isFinite(ratingValue)) {
        return res.status(400).json({ error: `Invalid rating value after processing: ${ratingValue}` });
      }
      
      console.log('Inserting rating:', { 
        userId, 
        themeId, 
        ratingValue, 
        originalRating: rating, 
        ratingNum,
        roundedRating,
        finalRating,
        type: typeof ratingValue
      });
      
      // Ensure we're inserting a valid number (0.5 and above are valid!)
      const insertValue = ratingValue;
      
      console.log('About to insert:', { userIdInt, themeIdInt, insertValue, type: typeof insertValue });
      
      stmt.run(userIdInt, themeIdInt, insertValue);
      res.json({ message: 'Rating saved successfully' });
    } catch (dbError) {
      console.error('Database error:', dbError);
      console.error('Error details:', {
        userId,
        themeId,
        ratingValue: Math.round(finalRating * 10) / 10,
        roundedRating,
        finalRating,
        errorMessage: dbError.message,
        errorCode: dbError.code,
        errorStack: dbError.stack
      });
      // Check if it's a constraint violation
      const insertValue = Math.round(finalRating * 10) / 10;
      
      // Log the full error for debugging
      console.error('Full database error:', {
        message: dbError.message,
        code: dbError.code,
        name: dbError.name,
        stack: dbError.stack,
        insertValue,
        finalRating,
        roundedRating
      });
      
      if (dbError.message && (dbError.message.includes('CHECK constraint') || dbError.message.includes('constraint') || dbError.message.includes('CHECK'))) {
        // Log the actual error for debugging
        console.error('CHECK constraint violation:', {
          ratingValue: insertValue,
          roundedRating,
          finalRating,
          originalRating: rating,
          errorMessage: dbError.message,
          errorCode: dbError.code
        });
        
        // The constraint should allow 0-10, so if we're getting this error, something is wrong
        // Check if the value is actually within bounds before reporting error
        if (insertValue >= 0 && insertValue <= 10) {
          // Value is valid but database rejected it - likely a database schema issue
          // Return the actual database error message for debugging
          return res.status(500).json({ 
            error: `Database constraint error: Rating value ${insertValue} should be valid (0-10) but was rejected by the database.`,
            details: dbError.message,
            attemptedValue: insertValue,
            databaseError: dbError.message
          });
        }
        
        // Value is actually outside bounds (shouldn't happen due to earlier validation)
        return res.status(400).json({ error: `Database constraint error. Rating value ${insertValue} is outside the valid range (0-10).` });
      }
      throw dbError; // Re-throw to be caught by outer catch
    }
  } catch (error) {
    console.error('Rating error:', error);
    console.error('Error details:', {
      themeId,
      rating,
      userId,
      errorMessage: error.message,
      errorStack: error.stack
    });
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

app.get('/api/ratings/theme/:themeId', (req, res) => {
  try {
    const { themeId } = req.params;

    const stmt = db.prepare(`
      SELECT 
        AVG(rating) as averageRating,
        COUNT(*) as totalRatings
      FROM ratings
      WHERE theme_id = ?
    `);

    const result = stmt.get(themeId);
    const avgRating = result.averageRating ? parseFloat(result.averageRating) : null;
    res.json({
      averageRating: avgRating, // Return as number, not string
      totalRatings: result.totalRatings || 0
    });
  } catch (error) {
    console.error('Get rating error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/ratings/user/:themeId', authenticateToken, (req, res) => {
  try {
    const { themeId } = req.params;
    const userId = req.user.id;

    const stmt = db.prepare('SELECT rating FROM ratings WHERE user_id = ? AND theme_id = ?');
    const result = stmt.get(userId, themeId);

    res.json({ rating: result ? result.rating : null });
  } catch (error) {
    console.error('Get user rating error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Leaderboard route (basic - just ratings)
app.get('/api/leaderboard', (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const type = req.query.type || null; // 'OP' or 'ED' or null for all

    let query = `
      SELECT 
        r.theme_id,
        AVG(r.rating) as averageRating,
        COUNT(*) as totalRatings
      FROM ratings r
      GROUP BY r.theme_id
      HAVING COUNT(*) >= 1
      ORDER BY averageRating DESC, totalRatings DESC
      LIMIT ?
    `;

    const stmt = db.prepare(query);
    const results = stmt.all(limit);

    res.json(results);
  } catch (error) {
    console.error('Leaderboard error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Full leaderboard endpoint with theme details - system-wide caching, updates every 3 hours
app.get('/api/leaderboard/full', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const forceRefresh = req.query.refresh === 'true';
    
    // Check cache in database
    const cacheStmt = db.prepare('SELECT * FROM leaderboard_cache ORDER BY id DESC LIMIT 1');
    const cached = cacheStmt.get();
    
    const nowTimestamp = Date.now();
    const maxAge = 3 * 60 * 60 * 1000; // 3 hours

    // If cache exists and is less than 3 hours old, return cached data (unless force refresh)
    if (!forceRefresh && cached && (nowTimestamp - cached.timestamp) < maxAge) {
      const cacheAge = Math.round((nowTimestamp - cached.timestamp) / (60 * 60 * 1000));
      console.log(`Returning cached leaderboard data (age: ${cacheAge} hours)`);
      return res.json({
        leaderboard: JSON.parse(cached.data),
        cached: true,
        cacheAge: cacheAge,
        cacheTimestamp: cached.timestamp // Return the actual timestamp for accurate countdown
      });
    }
    
    // Clear cache if force refresh
    if (forceRefresh && cached) {
      const deleteCache = db.prepare('DELETE FROM leaderboard_cache');
      deleteCache.run();
      console.log('Force refreshing leaderboard cache...');
    }

    // Cache expired or doesn't exist, fetch fresh data
    console.log('Fetching fresh leaderboard data from database and AnimeThemes API...');
    
    // Get ratings from database
    const query = `
      SELECT 
        r.theme_id,
        AVG(r.rating) as averageRating,
        COUNT(*) as totalRatings
      FROM ratings r
      GROUP BY r.theme_id
      HAVING COUNT(*) >= 1
      ORDER BY averageRating DESC, totalRatings DESC
      LIMIT ?
    `;
    const stmt = db.prepare(query);
    const items = stmt.all(limit);

    if (items.length === 0) {
      return res.json({ leaderboard: [], cached: false });
    }

    // Fetch theme details from AnimeThemes API with delays to avoid rate limits
    const API_BASE = 'https://api.animethemes.moe';
    const leaderboardData = [];
    
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      try {
        // Add delay between requests to avoid rate limiting
        if (i > 0) {
          await new Promise(resolve => setTimeout(resolve, 800));
        }
        
        const themeResponse = await axios.get(`${API_BASE}/animetheme/${item.theme_id}`, {
          params: { include: 'anime,anime.images,song,song.artists' }
        });
        
        console.log(`Leaderboard: Fetching theme ${item.theme_id}`);

        const themeData = themeResponse.data.animetheme || themeResponse.data.data;
        const included = themeResponse.data.included || [];

        // Extract anime data
        let animeName = 'Unknown Anime';
        let animeSlug = '';
        let animeImage = '';
        
        console.log(`Leaderboard: Extracting image for theme ${item.theme_id}`);
        
        let animeData = null;
        if (themeData.anime) {
          animeData = Array.isArray(themeData.anime) ? themeData.anime[0] : themeData.anime;
          animeName = animeData.name || animeData.attributes?.name || 'Unknown Anime';
          animeSlug = animeData.slug || animeData.attributes?.slug || '';
        } else {
          const animeRel = themeData.relationships?.anime?.data;
          if (animeRel) {
            animeData = included.find((item) => 
              item.type === 'anime' && (item.id === animeRel.id || item.id === animeRel)
            );
            if (animeData) {
              animeName = animeData.name || animeData.attributes?.name || 'Unknown Anime';
              animeSlug = animeData.slug || animeData.attributes?.slug || '';
            }
          }
        }
        
        // First try to extract from included resources in theme response
        let animeImages = included.filter((item) => item.type === 'image' || item.type === 'animeimage');
        
        // Check if anime object has images directly
        if (animeData && animeData.images) {
          const directImages = Array.isArray(animeData.images) ? animeData.images : [animeData.images];
          animeImages = [...animeImages, ...directImages];
        }
        
        // Check relationships for image IDs
        const animeRel = themeData.relationships?.anime?.data;
        if (animeRel && animeImages.length === 0) {
          const imageRelationships = animeData?.relationships?.images?.data || 
                                   themeData.relationships?.anime?.data?.relationships?.images?.data;
          if (imageRelationships) {
            const imageIds = Array.isArray(imageRelationships) 
              ? imageRelationships.map((rel) => rel.id || rel)
              : [imageRelationships.id || imageRelationships];
            
            animeImages = included.filter((img) => 
              (img.type === 'image' || img.type === 'animeimage') && 
              (imageIds.includes(img.id) || imageIds.includes(String(img.id)))
            );
          }
        }
        
        if (animeImages.length > 0) {
          let selectedImage = animeImages.find((img) => {
            const attrs = img.attributes || img;
            const facet = attrs.facet?.toLowerCase() || '';
            return facet.includes('large') && facet.includes('cover');
          });
          
          if (!selectedImage) {
            selectedImage = animeImages.find((img) => {
              const attrs = img.attributes || img;
              const facet = attrs.facet?.toLowerCase() || '';
              return facet.includes('small') && facet.includes('cover');
            });
          }
          
          if (!selectedImage && animeImages.length > 0) {
            selectedImage = animeImages[0];
          }
          
          if (selectedImage) {
            const imageData = selectedImage.attributes || selectedImage;
            if (imageData.link) {
              animeImage = imageData.link;
            } else if (imageData.filename) {
              animeImage = `https://api.animethemes.moe/image/${imageData.filename}`;
            } else if (imageData.path) {
              animeImage = `https://api.animethemes.moe/image/${imageData.path}`;
            }
            
            if (animeImage && !animeImage.includes('?')) {
              animeImage = animeImage.replace(/\/image\/(.+)$/, '/image/$1?size=large');
            }
          }
        }
        
        // Extract anime image - fetch anime details separately if still no image
        if (animeSlug && !animeImage) {
          try {
            await new Promise(resolve => setTimeout(resolve, 200));
            const animeDetailResponse = await axios.get(`${API_BASE}/anime/${animeSlug}`, {
              params: { include: 'images' }
            });
            
            const animeDetailData = animeDetailResponse.data.anime;
            const animeDetailIncluded = animeDetailResponse.data.included || [];
            
            let animeImages = animeDetailIncluded.filter((item) => item.type === 'image' || item.type === 'animeimage');
            
            // Also check relationships
            const animeDetailAttributes = animeDetailData?.attributes || animeDetailData;
            const imageRelationships = animeDetailAttributes?.relationships?.images?.data || 
                                      animeDetailData?.relationships?.images?.data;
            
            if (imageRelationships && animeImages.length === 0) {
              const imageIds = Array.isArray(imageRelationships) 
                ? imageRelationships.map((rel) => rel.id || rel)
                : [imageRelationships.id || imageRelationships];
              
              animeImages = animeDetailIncluded.filter((img) => 
                (img.type === 'image' || img.type === 'animeimage') && 
                (imageIds.includes(img.id) || imageIds.includes(String(img.id)))
              );
            }
            
            if (animeImages.length > 0) {
              let selectedImage = animeImages.find((img) => {
                const attrs = img.attributes || img;
                const facet = attrs.facet?.toLowerCase() || '';
                return facet.includes('large') && facet.includes('cover');
              });
              
              if (!selectedImage) {
                selectedImage = animeImages.find((img) => {
                  const attrs = img.attributes || img;
                  const facet = attrs.facet?.toLowerCase() || '';
                  return facet.includes('small') && facet.includes('cover');
                });
              }
              
              if (!selectedImage && animeImages.length > 0) {
                selectedImage = animeImages[0];
              }
              
              if (selectedImage) {
                const imageData = selectedImage.attributes || selectedImage;
                if (imageData.link) {
                  animeImage = imageData.link;
                } else if (imageData.filename) {
                  animeImage = `https://api.animethemes.moe/image/${imageData.filename}`;
                } else if (imageData.path) {
                  animeImage = `https://api.animethemes.moe/image/${imageData.path}`;
                }
                
                if (animeImage && !animeImage.includes('?')) {
                  animeImage = animeImage.replace(/\/image\/(.+)$/, '/image/$1?size=large');
                }
                console.log(`Leaderboard: Final image URL from separate fetch: ${animeImage}`);
              }
            }
          } catch (e) {
            // Ignore errors fetching anime images
            console.error(`Error fetching anime image for ${animeSlug}:`, e.message);
          }
        }
        
        console.log(`Leaderboard: Final image for ${animeName}: ${animeImage || 'NONE'}`);

        // Extract song data
        let songTitle = '';
        let songId = null;
        let songResources = [];
        let songArtists = [];
        
        // Extract artists from included resources
        const artistsIncluded = included.filter((item) => item.type === 'artist');
        if (artistsIncluded.length > 0) {
          songArtists = artistsIncluded.map((artist) => {
            return artist.name || artist.attributes?.name || '';
          }).filter((name) => name);
        }
        
        if (themeData.song) {
          const song = Array.isArray(themeData.song) ? themeData.song[0] : themeData.song;
          songTitle = song.title || song.attributes?.title || '';
          songId = song.id || song.attributes?.id;
        } else {
          const songRel = themeData.relationships?.song?.data;
          if (songRel) {
            const songFromIncluded = included.find((item) => 
              item.type === 'song' && (item.id === songRel.id || item.id === songRel)
            );
            if (songFromIncluded) {
              songTitle = songFromIncluded.title || songFromIncluded.attributes?.title || '';
              songId = songFromIncluded.id || songFromIncluded.attributes?.id;
            }
          }
        }

        // Fetch song resources and artists if songId exists
        if (songId) {
          try {
            await new Promise(resolve => setTimeout(resolve, 200));
            const songResponse = await axios.get(`${API_BASE}/song/${songId}`, {
              params: { include: 'resources,artists' }
            });
            const songIncluded = songResponse.data.included || [];
            const resources = songIncluded.filter((item) => item.type === 'resource');
            songResources = resources.map((resource) => {
              const resData = resource.attributes || resource;
              return {
                id: resource.id,
                link: resData.link || '',
                site: resData.site || ''
              };
            }).filter((r) => r.link && r.site);
            
            // Extract artists from song response if not already found
            if (songArtists.length === 0) {
              const artists = songIncluded.filter((item) => item.type === 'artist');
              songArtists = artists.map((artist) => {
                return artist.name || artist.attributes?.name || '';
              }).filter((name) => name);
            }
          } catch (e) {
            // Ignore errors fetching resources
          }
        }

        const themeAttributes = themeData.attributes || themeData;
        leaderboardData.push({
          theme_id: item.theme_id,
          averageRating: parseFloat(item.averageRating).toFixed(2),
          totalRatings: item.totalRatings,
          theme: {
            id: parseInt(themeAttributes.id || themeData.id),
            type: themeAttributes.type || themeData.type || 'OP',
            sequence: themeAttributes.sequence !== undefined ? themeAttributes.sequence : (themeData.sequence || 1),
            anime: {
              name: animeName,
              slug: animeSlug,
              image: animeImage
            },
            song: {
              title: songTitle,
              id: songId,
              resources: songResources,
              artists: songArtists
            }
          }
        });
      } catch (error) {
        if (error.response?.status === 429) {
          console.error(`Rate limited while fetching theme ${item.theme_id}, skipping`);
        } else {
          console.error(`Error fetching theme ${item.theme_id}:`, error.message);
        }
        // Still include the item with basic data
        leaderboardData.push({
          theme_id: item.theme_id,
          averageRating: parseFloat(item.averageRating).toFixed(2),
          totalRatings: item.totalRatings,
          theme: null
        });
      }
    }

    // Clear old cache and save new data (force refresh to get images)
    const deleteOldCache = db.prepare('DELETE FROM leaderboard_cache');
    deleteOldCache.run();
    
    const insertCache = db.prepare(`
      INSERT INTO leaderboard_cache (data, timestamp)
      VALUES (?, ?)
    `);
    insertCache.run(JSON.stringify(leaderboardData), nowTimestamp);

    console.log(`Cached ${leaderboardData.length} leaderboard items`);
    res.json({ 
      leaderboard: leaderboardData, 
      cached: false,
      cacheTimestamp: nowTimestamp // Return timestamp even for fresh data
    });
  } catch (error) {
    console.error('Error fetching leaderboard data:', error);
    res.status(500).json({ error: 'Failed to fetch leaderboard data', message: error.message });
  }
});

// Carousel cache endpoint - system-wide caching, updates once per 24 hours
app.get('/api/carousel', async (req, res) => {
  try {
    const now = new Date();
    const currentYear = now.getFullYear();
    const month = now.getMonth();
    let currentSeason = 'Winter';
    if (month >= 2 && month < 5) currentSeason = 'Spring';
    else if (month >= 5 && month < 8) currentSeason = 'Summer';
    else if (month >= 8 && month < 11) currentSeason = 'Fall';

    // Force refresh if ?refresh=true query parameter is present
    const forceRefresh = req.query.refresh === 'true';
    
    // Check cache in database
    const cacheStmt = db.prepare('SELECT * FROM carousel_cache WHERE season = ? AND year = ?');
    const cached = cacheStmt.get(currentSeason, currentYear);
    
    const nowTimestamp = Date.now();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours

    // If cache exists and is less than 24 hours old, return cached data (unless force refresh)
    if (!forceRefresh && cached && (nowTimestamp - cached.timestamp) < maxAge) {
      const cacheAge = Math.round((nowTimestamp - cached.timestamp) / (60 * 60 * 1000));
      console.log(`Returning cached carousel data (age: ${cacheAge} hours)`);
      return res.json({
        themes: JSON.parse(cached.data),
        cached: true,
        cacheAge: cacheAge
      });
    }
    
    // Clear cache if force refresh
    if (forceRefresh && cached) {
      const deleteCache = db.prepare('DELETE FROM carousel_cache WHERE season = ? AND year = ?');
      deleteCache.run(currentSeason, currentYear);
      console.log('Force refreshing carousel cache...');
    }

    // Cache expired or doesn't exist, fetch fresh data
    console.log('Fetching fresh carousel data from AnimeThemes API...');
    const API_BASE = 'https://api.animethemes.moe';
    const API_URL = process.env.API_URL || 'http://localhost:3001';

    // Fetch anime list for current season
    const response = await axios.get(`${API_BASE}/anime`, {
      params: {
        'filter[year]': currentYear,
        'filter[season]': currentSeason,
        'filter[media_format]': 'TV',
        'page[size]': 30,
        sort: 'name'
      }
    });

    const animeList = response.data.anime || [];
    if (animeList.length === 0) {
      return res.json({ themes: [], cached: false });
    }

    // Fetch lightweight theme data and ratings for popularity calculation
    const popularityChecks = await Promise.all(
      animeList.slice(0, 30).map(async (anime) => {
        try {
          const animeIdentifier = anime.slug || anime.id;
          const animeResponse = await axios.get(`${API_BASE}/anime/${animeIdentifier}`, {
            params: { include: 'animethemes' }
          });

          const animeData = animeResponse.data.anime;
          if (!animeData || !animeData.animethemes) {
            return { anime, popularityScore: 0 };
          }

          const animethemes = Array.isArray(animeData.animethemes) ? animeData.animethemes : [animeData.animethemes];
          const themeIds = animethemes.map((theme) => {
            const themeAttrs = theme.attributes || theme;
            return parseInt(themeAttrs.id || theme.id);
          }).filter(Boolean);

          if (themeIds.length === 0) {
            return { anime, popularityScore: 0 };
          }

          // Fetch ratings directly from database (more efficient than HTTP call)
          const ratingStmt = db.prepare(`
            SELECT 
              AVG(rating) as averageRating,
              COUNT(*) as totalRatings
            FROM ratings
            WHERE theme_id = ?
          `);
          
          const ratingPromises = themeIds.map(async (themeId) => {
            try {
              const result = ratingStmt.get(themeId);
              const avgRating = result.averageRating ? parseFloat(result.averageRating) : 0;
              return {
                avgRating: avgRating,
                totalRatings: result.totalRatings || 0
              };
            } catch {
              return { avgRating: 0, totalRatings: 0 };
            }
          });

          const ratings = await Promise.all(ratingPromises);
          const maxScore = Math.max(...ratings.map(r => r.avgRating * Math.log(r.totalRatings + 1) * 10), 0.1);

          return { anime, popularityScore: maxScore };
        } catch {
          return { anime, popularityScore: 0 };
        }
      })
    );

    // Sort by popularity and take top 10
    const topAnime = popularityChecks
      .filter(item => item.popularityScore > 0)
      .sort((a, b) => b.popularityScore - a.popularityScore)
      .slice(0, 10);

    if (topAnime.length === 0) {
      return res.json({ themes: [], cached: false });
    }

    // Fetch full details (with images) only for top 10
    const themes = [];
    const fullDetailPromises = topAnime.map(async ({ anime, popularityScore }) => {
      try {
        if (!anime) {
          console.error('Carousel: anime object is undefined');
          return [];
        }
        const animeIdentifier = anime.slug || anime.id || anime.attributes?.slug || anime.attributes?.id;
        if (!animeIdentifier) {
          console.error('Carousel: No identifier found for anime:', anime);
          return [];
        }
        const animeResponse = await axios.get(`${API_BASE}/anime/${animeIdentifier}`, {
          params: { include: 'animethemes.song,animethemes.song.artists,images' }
        });
        
        // We'll fetch song resources separately to avoid nested include issues

        const animeData = animeResponse.data.anime;
        if (!animeData || !animeData.animethemes) {
          return [];
        }

        const animethemes = Array.isArray(animeData.animethemes) ? animeData.animethemes : [animeData.animethemes];
        if (animethemes.length === 0) {
          return [];
        }

        // Extract anime image
        let animeImage = '';
        const included = animeResponse.data.included || [];
        let animeImages = included.filter((item) => item.type === 'image' || item.type === 'animeimage');
        
        const animeName = anime.name || anime.attributes?.name || anime.slug || 'Unknown';
        console.log(`Carousel: Checking images for ${animeName}`);
        console.log(`Carousel: Found ${animeImages.length} images in included resources`);
        
        // Check if anime object has images directly
        if (animeData && animeData.images) {
          const directImages = Array.isArray(animeData.images) ? animeData.images : [animeData.images];
          console.log(`Carousel: Found ${directImages.length} images directly in animeData.images`);
          animeImages = [...animeImages, ...directImages];
        }

        const animeAttributes = animeData.attributes || animeData;
        const imageRelationships = animeAttributes.relationships?.images?.data || 
                                  animeData.relationships?.images?.data ||
                                  animeAttributes.relationships?.animeimages?.data ||
                                  animeData.relationships?.animeimages?.data;

        console.log(`Carousel: Image relationships:`, imageRelationships ? 'Found' : 'None');

        if (imageRelationships && animeImages.length === 0) {
          const imageIds = Array.isArray(imageRelationships) 
            ? imageRelationships.map((rel) => rel.id || rel)
            : [imageRelationships.id || imageRelationships];

          animeImages = included.filter((img) => 
            (img.type === 'image' || img.type === 'animeimage') && 
            (imageIds.includes(img.id) || imageIds.includes(String(img.id)))
          );
          console.log(`Carousel: Found ${animeImages.length} images via relationships`);
        }

        if (animeImages.length > 0) {
          console.log(`Carousel: Processing ${animeImages.length} images for ${animeName}`);
          let selectedImage = animeImages.find((img) => {
            const attrs = img.attributes || img;
            const facet = attrs.facet?.toLowerCase() || '';
            return facet.includes('large') && facet.includes('cover');
          });

          if (!selectedImage) {
            selectedImage = animeImages.find((img) => {
              const attrs = img.attributes || img;
              const facet = attrs.facet?.toLowerCase() || '';
              return facet.includes('small') && facet.includes('cover');
            });
          }

          if (!selectedImage && animeImages.length > 0) {
            selectedImage = animeImages[0];
          }

          if (selectedImage) {
            const imageData = selectedImage.attributes || selectedImage;
            console.log(`Carousel: Selected image data:`, {
              link: imageData.link,
              filename: imageData.filename,
              path: imageData.path,
              facet: imageData.facet
            });
            
            if (imageData.link) {
              animeImage = imageData.link;
            } else if (imageData.filename) {
              animeImage = `https://api.animethemes.moe/image/${imageData.filename}`;
            } else if (imageData.path) {
              animeImage = `https://api.animethemes.moe/image/${imageData.path}`;
            }

            if (animeImage && !animeImage.includes('?')) {
              animeImage = animeImage.replace(/\/image\/(.+)$/, '/image/$1?size=large');
            }
            
            console.log(`Carousel: Final image URL for ${animeName}: ${animeImage}`);
          } else {
            console.log(`Carousel: No suitable image selected for ${animeName}`);
          }
        } else {
          console.log(`Carousel: No images found for ${animeName}`);
        }

        // Extract artists from included resources
        const artistsIncluded = included.filter((item) => item.type === 'artist');
        const artistsMap = new Map();
        artistsIncluded.forEach((artist) => {
          const artistName = artist.name || artist.attributes?.name || '';
          if (artistName) {
            // Map artist IDs to names
            artistsMap.set(artist.id, artistName);
          }
        });

        // Process all themes and fetch song resources
        const processedThemes = await Promise.all(animethemes.map(async (theme) => {
          const songs = Array.isArray(theme.song) ? theme.song : (theme.song ? [theme.song] : []);
          const song = songs[0];

          let songId = null;
          let songArtists = [];
          let songResources = [];
          
          if (song) {
            songId = song.id || song.attributes?.id || (song.attributes || song).id;
            // Check if song has artist relationships
            const songArtistsRel = song.relationships?.artists?.data || song.attributes?.relationships?.artists?.data;
            if (songArtistsRel) {
                const artistIds = Array.isArray(songArtistsRel) 
                  ? songArtistsRel.map((rel) => rel.id || rel)
                  : [songArtistsRel.id || songArtistsRel];
                songArtists = artistIds.map((id) => artistsMap.get(id)).filter((name) => name);
            }
          } else {
            const themeAttributes = theme.attributes || theme;
            const songRel = theme.relationships?.song?.data || themeAttributes.relationships?.song?.data;
            if (songRel) {
              const songFromIncluded = included.find((item) => 
                item.type === 'song' && (item.id === songRel.id || item.id === songRel)
              );
              if (songFromIncluded) {
                songId = songFromIncluded.id || songFromIncluded.attributes?.id;
                // Check if song has artist relationships
                const songArtistsRel = songFromIncluded.relationships?.artists?.data || songFromIncluded.attributes?.relationships?.artists?.data;
                if (songArtistsRel) {
                  const artistIds = Array.isArray(songArtistsRel) 
                    ? songArtistsRel.map((rel) => rel.id || rel)
                    : [songArtistsRel.id || songArtistsRel];
                  songArtists = artistIds.map((id) => artistsMap.get(id)).filter((name) => name);
                }
              }
            }
          }

          // Fetch song resources if songId exists
          if (songId) {
            try {
              await new Promise(resolve => setTimeout(resolve, 100)); // Small delay to avoid rate limits
              const songResponse = await axios.get(`${API_BASE}/song/${songId}`, {
                params: { include: 'resources,artists' }
              });
              const songIncluded = songResponse.data.included || [];
              const resources = songIncluded.filter((item) => item.type === 'resource');
              songResources = resources.map((resource) => {
                const resData = resource.attributes || resource;
                return {
                  id: resource.id,
                  link: resData.link || '',
                  site: resData.site || ''
                };
              }).filter((r) => r.link && r.site);
              
              // Extract artists from song response if not already found
              if (songArtists.length === 0) {
                const artists = songIncluded.filter((item) => item.type === 'artist');
                songArtists = artists.map((artist) => {
                  return artist.name || artist.attributes?.name || '';
                }).filter((name) => name);
              }
            } catch (e) {
              // Silently ignore errors fetching resources
            }
          }

          const themeAttributes = theme.attributes || theme;
          const themeSequence = themeAttributes.sequence !== undefined ? themeAttributes.sequence : (theme.sequence !== undefined ? theme.sequence : 1);
          const themeType = themeAttributes.type || theme.type || 'OP';

          return {
            id: parseInt(themeAttributes.id || theme.id),
            type: themeType,
            sequence: themeSequence,
            slug: themeAttributes.slug || theme.slug || '',
            anime: {
              name: animeData.name || animeData.attributes?.name || anime.name || anime.attributes?.name || 'Unknown Anime',
              slug: animeData.slug || animeData.attributes?.slug || anime.slug || anime.attributes?.slug || '',
              year: animeData.year || animeData.attributes?.year || anime.year || anime.attributes?.year || currentYear,
              season: animeData.season || animeData.attributes?.season || anime.season || anime.attributes?.season || currentSeason,
              synopsis: ((animeData.synopsis || animeData.attributes?.synopsis || anime.synopsis || anime.attributes?.synopsis || '')).replace(/<[^>]*>/g, '').substring(0, 150) + (((animeData.synopsis || animeData.attributes?.synopsis || anime.synopsis || anime.attributes?.synopsis || '')).length > 150 ? '...' : ''),
              image: animeImage,
            },
            song: song ? { 
              title: (song.attributes || song).title || song.title || '',
              id: songId,
              artists: songArtists.length > 0 ? songArtists : undefined,
              resources: songResources.length > 0 ? songResources : undefined
            } : undefined,
            trendingScore: popularityScore,
          };
        }));

        return processedThemes;
      } catch (e) {
        const animeName = anime.name || anime.attributes?.name || anime.slug || 'Unknown';
        console.error(`Error fetching themes for ${animeName}:`, e.message);
        console.error('Full error:', e);
        return [];
      }
    });

    const fullDetailResults = await Promise.all(fullDetailPromises);
    const validThemes = fullDetailResults
      .filter((t) => Array.isArray(t) && t.length > 0)
      .flat();
    themes.push(...validThemes);

    // Group themes by anime
    const themesByAnime = new Map();
    themes.forEach((theme) => {
      const animeSlug = theme.anime?.slug || 'unknown';
      if (!themesByAnime.has(animeSlug)) {
        themesByAnime.set(animeSlug, []);
      }
      themesByAnime.get(animeSlug).push(theme);
    });

    const groupedThemes = Array.from(themesByAnime.values()).map((animeThemes) => {
      const maxScore = Math.max(...animeThemes.map(t => t.trendingScore || 0));
      // Sort themes: OP first, then by sequence
      const sortedThemes = animeThemes.sort((a, b) => {
        if (a.type !== b.type) {
          return a.type === 'OP' ? -1 : 1;
        }
        return (a.sequence || 0) - (b.sequence || 0);
      });
      // Return all themes for this anime (OP and ED)
      return {
        themes: sortedThemes.map(({ trendingScore, ...theme }) => theme),
        trendingScore: maxScore
      };
    });

    const sortedThemes = groupedThemes
      .sort((a, b) => (b.trendingScore || 0) - (a.trendingScore || 0))
      .slice(0, 10)
      .map(group => group.themes);

    // Only cache if we have valid themes
    if (sortedThemes.length > 0) {
      // Clear old cache and save new data (force refresh to get images)
      const deleteCache = db.prepare('DELETE FROM carousel_cache WHERE season = ? AND year = ?');
      deleteCache.run(currentSeason, currentYear);
      
      const insertCache = db.prepare(`
        INSERT INTO carousel_cache (season, year, data, timestamp)
        VALUES (?, ?, ?, ?)
      `);
      insertCache.run(currentSeason, currentYear, JSON.stringify(sortedThemes), nowTimestamp);

      console.log(`Cached ${sortedThemes.length} anime groups for ${currentSeason} ${currentYear}`);
      res.json({ themes: sortedThemes, cached: false });
    } else {
      console.log('No themes found, returning empty array without caching');
      res.json({ themes: [], cached: false });
    }
  } catch (error) {
    console.error('Error fetching carousel data:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ error: 'Failed to fetch carousel data', message: error.message, stack: error.stack });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Anime image proxy endpoint - fetches from AniList API to avoid CORS
app.get('/api/anime-image', async (req, res) => {
  try {
    const { name, year } = req.query;
    
    if (!name) {
      return res.status(400).json({ error: 'Anime name is required' });
    }
    
    // GraphQL query to search for anime by name
    const query = `query ($search: String) {
      Page(page: 1, perPage: 10) {
        media(search: $search, type: ANIME) {
          id
          title {
            romaji
            english
          }
          coverImage {
            extraLarge
            large
          }
          startDate {
            year
          }
        }
      }
    }`;
    
    const response = await axios.post('https://graphql.anilist.co', {
      query: query,
      variables: {
        search: name,
      },
    }, {
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    });
    
    if (response.data?.data?.Page?.media && response.data.data.Page.media.length > 0) {
      // Try to find exact match by year if available
      let selectedAnime = null;
      if (year) {
        const yearNum = parseInt(year);
        selectedAnime = response.data.data.Page.media.find((anime) => {
          return anime.startDate?.year === yearNum;
        });
      }
      
      // If no year match, use the first result
      if (!selectedAnime) {
        selectedAnime = response.data.data.Page.media[0];
      }
      
      // Get high-resolution image URL (extraLarge is highest quality)
      const imageUrl = selectedAnime?.coverImage?.extraLarge || selectedAnime?.coverImage?.large;
      
      if (imageUrl) {
        return res.json({ imageUrl });
      }
    }
    
    res.status(404).json({ error: 'Image not found' });
  } catch (error) {
    console.error('Error fetching anime image from AniList:', error);
    res.status(500).json({ error: 'Failed to fetch anime image' });
  }
});

app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});


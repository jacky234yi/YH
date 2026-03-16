import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';

const db = new Database('database.sqlite');

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL, -- admin, supplier, factory, seller
    factory_id INTEGER, -- For suppliers to link to a factory
    balance REAL DEFAULT 0,
    points INTEGER DEFAULT 0,
    level TEXT DEFAULT 'normal', -- normal, member, agent
    total_recharge REAL DEFAULT 0,
    total_spent REAL DEFAULT 0,
    invite_code TEXT UNIQUE,
    inviter_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (inviter_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    category TEXT,
    price_original REAL NOT NULL,
    price_member REAL NOT NULL,
    price_agent REAL NOT NULL,
    image_url TEXT,
    image_urls TEXT,
    size_chart_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (supplier_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS product_skus (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    size TEXT NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    buyer_id INTEGER NOT NULL,
    total_amount REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending', -- pending, paid, shipped, completed, cancelled
    shipping_info TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (buyer_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    sku_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    price REAL NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (sku_id) REFERENCES product_skus(id)
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    type TEXT NOT NULL, -- recharge, payment, refund
    status TEXT NOT NULL DEFAULT 'pending', -- pending, approved, rejected, completed
    proof_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS points_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    points INTEGER NOT NULL,
    type TEXT NOT NULL, -- earned, spent
    order_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS logistics_bills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER NOT NULL,
    buyer_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    document_url TEXT,
    status TEXT NOT NULL DEFAULT 'pending', -- pending, paid, auto_paid
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    paid_at DATETIME,
    FOREIGN KEY (sender_id) REFERENCES users(id),
    FOREIGN KEY (buyer_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS order_queries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    buyer_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    reply TEXT,
    status TEXT NOT NULL DEFAULT 'pending', -- pending, resolved
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (buyer_id) REFERENCES users(id)
  );
`);

// Create default admin if not exists
const adminExists = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
if (!adminExists) {
  const hash = bcrypt.hashSync('admin123', 10);
  db.prepare('INSERT INTO users (username, password, role) VALUES (?, ?, ?)').run('admin', hash, 'admin');
}

// Add new columns to products table if they don't exist
try {
  db.exec('ALTER TABLE products ADD COLUMN image_urls TEXT');
} catch (e) {
  // Column might already exist
}
try {
  db.exec('ALTER TABLE products ADD COLUMN size_chart_url TEXT');
} catch (e) {
  // Column might already exist
}

try {
  db.exec('ALTER TABLE orders ADD COLUMN attachment_url TEXT');
} catch (e) {}

// Migration for invitation system
try {
  db.exec('ALTER TABLE users ADD COLUMN invite_code TEXT UNIQUE');
} catch (e) {}
try {
  db.exec('ALTER TABLE users ADD COLUMN inviter_id INTEGER');
} catch (e) {}

// Migration for user levels
try {
  db.exec("ALTER TABLE users ADD COLUMN level TEXT DEFAULT 'normal'");
} catch (e) {}

// Migration for order queries reply
try {
  db.exec("ALTER TABLE order_queries ADD COLUMN reply TEXT");
} catch (e) {}
try {
  db.exec('ALTER TABLE users ADD COLUMN total_recharge REAL DEFAULT 0');
} catch (e) {}
try {
  db.exec('ALTER TABLE users ADD COLUMN total_spent REAL DEFAULT 0');
} catch (e) {}

// Initialize invite codes for users who don't have one
const usersWithoutCode = db.prepare('SELECT id FROM users WHERE invite_code IS NULL').all();
if (usersWithoutCode.length > 0) {
  const generateCode = () => Math.random().toString(36).substring(2, 8).toUpperCase();
  const updateStmt = db.prepare('UPDATE users SET invite_code = ? WHERE id = ?');
  usersWithoutCode.forEach((u: any) => {
    let code = generateCode();
    // Simple retry if code exists (unlikely for small sets)
    try {
      updateStmt.run(code, u.id);
    } catch (e) {
      updateStmt.run(generateCode() + u.id, u.id);
    }
  });
}

// Ensure existing factory and supplier users are set to agent level
try {
  db.exec("UPDATE users SET level = 'agent' WHERE role IN ('factory', 'supplier') AND level = 'normal'");
} catch (e) {
  console.error('Failed to update factory/supplier levels:', e);
}

export default db;

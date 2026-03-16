import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from './src/db.js';
import multer from 'multer';
import fs from 'fs';

const JWT_SECRET = 'super-secret-key-for-denim-b2b';

const generateInviteCode = () => Math.random().toString(36).substring(2, 8).toUpperCase();

// Ensure uploads directory exists
const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir)
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
    cb(null, uniqueSuffix + path.extname(file.originalname))
  }
});
const upload = multer({ storage: storage });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());
  app.use('/uploads', express.static(uploadDir));

  // --- WebSocket Setup ---
  const wss = new WebSocketServer({ noServer: true });
  const clients = new Set<WebSocket>();

  wss.on('connection', (ws) => {
    clients.add(ws);
    ws.on('close', () => clients.delete(ws));
  });

  const broadcast = (event: string, data: any) => {
    const message = JSON.stringify({ event, data });
    for (const client of clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  };

  const checkUserLevelUpgrade = (userId: number, lastRechargeAmount: number = 0) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user) return;

    if (user.role === 'factory' || user.role === 'supplier') {
      if (user.level !== 'agent') {
        db.prepare('UPDATE users SET level = \'agent\' WHERE id = ?').run(userId);
        broadcast('user_level_upgraded', { userId, newLevel: 'agent' });
      }
      return;
    }

    if (user.role !== 'seller') return;

    let newLevel = user.level;

    // Normal -> Member
    if (newLevel === 'normal') {
      const daysRegistered = (Date.now() - new Date(user.created_at).getTime()) / (1000 * 60 * 60 * 24);
      if (daysRegistered >= 60 || user.total_spent >= 2000 || lastRechargeAmount >= 1000 || user.total_recharge >= 1000) {
        newLevel = 'member';
      }
    }

    // Member -> Agent
    if (newLevel === 'member') {
      const inviteCount = db.prepare('SELECT COUNT(*) as count FROM users WHERE inviter_id = ?').get(userId) as any;
      if (inviteCount.count >= 1) {
        // Check volume
        const volumeData = db.prepare(`
          SELECT oi.quantity, ps.size, p.category
          FROM order_items oi
          JOIN orders o ON oi.order_id = o.id
          JOIN product_skus ps ON oi.sku_id = ps.id
          JOIN products p ON oi.product_id = p.id
          WHERE (o.buyer_id = ? OR o.buyer_id IN (SELECT id FROM users WHERE inviter_id = ?))
          AND o.status IN ('paid', 'shipped', 'completed')
          AND p.category = '牛仔裤'
        `).all(userId, userId) as any[];

        let weightedVolume = 0;
        for (const item of volumeData) {
          const size = item.size.toUpperCase();
          const isLargeSize = size.includes('XL') || size.includes('XXL') || size.includes('XXXL') || /^[2-9]XL$/.test(size);
          weightedVolume += item.quantity * (isLargeSize ? 1.2 : 1);
        }

        if (weightedVolume >= 400 || user.total_recharge >= 10000 || lastRechargeAmount >= 10000) {
          newLevel = 'agent';
        }
      }
    }

    if (newLevel !== user.level) {
      db.prepare('UPDATE users SET level = ? WHERE id = ?').run(newLevel, userId);
      broadcast('user_level_upgraded', { userId, newLevel });
    }
  };

  // --- Middleware ---
  const authenticateToken = (req: any, res: any, next: any) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token == null) return res.sendStatus(401);

    jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
      if (err) return res.sendStatus(403);
      req.user = user;
      next();
    });
  };

  // --- API Routes ---

  // Upload
  app.post('/api/upload', authenticateToken, upload.single('image'), (req: any, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const imageUrl = `/uploads/${req.file.filename}`;
    res.json({ url: imageUrl });
  });

  // Auth
  app.post('/api/auth/register', (req, res) => {
    const { username, password, factory_id, invite_code: usedCode } = req.body;
    const role = 'seller'; // Force role to seller for public registration
    const level = 'normal'; // Sellers default to normal
    try {
      const hash = bcrypt.hashSync(password, 10);
      
      let inviter_id = null;
      if (usedCode) {
        const inviter = db.prepare('SELECT id FROM users WHERE invite_code = ?').get(usedCode) as any;
        if (inviter) {
          inviter_id = inviter.id;
        }
      }

      const myInviteCode = generateInviteCode();
      const stmt = db.prepare('INSERT INTO users (username, password, role, factory_id, invite_code, inviter_id, level) VALUES (?, ?, ?, ?, ?, ?, ?)');
      const info = stmt.run(username, hash, role, factory_id || null, myInviteCode, inviter_id, level);
      res.json({ id: info.lastInsertRowid, username, role, invite_code: myInviteCode });
    } catch (error: any) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        res.status(400).json({ error: 'Username or Invite Code already exists' });
      } else {
        res.status(500).json({ error: error.message });
      }
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = jwt.sign({ id: user.id, username: user.username, role: user.role, factory_id: user.factory_id }, JWT_SECRET);
    checkUserLevelUpgrade(user.id);
    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as any;
    res.json({ token, user: { id: updatedUser.id, username: updatedUser.username, role: updatedUser.role, balance: updatedUser.balance, points: updatedUser.points, invite_code: updatedUser.invite_code, level: updatedUser.level } });
  });

  app.get('/api/auth/me', authenticateToken, (req: any, res) => {
    checkUserLevelUpgrade(req.user.id);
    const user = db.prepare('SELECT id, username, role, factory_id, balance, points, invite_code, level FROM users WHERE id = ?').get(req.user.id);
    res.json(user);
  });

  // Users
  app.get('/api/users', authenticateToken, (req: any, res) => {
    if (req.user.role === 'admin') {
      const users = db.prepare('SELECT id, username, role, factory_id, balance, points, invite_code, inviter_id, level, total_recharge, total_spent, created_at FROM users').all();
      res.json(users);
    } else if (req.user.role === 'factory') {
      const users = db.prepare('SELECT id, username, role, balance, points, invite_code, inviter_id, level, created_at FROM users WHERE factory_id = ?').all(req.user.id);
      res.json(users);
    } else {
      res.status(403).json({ error: 'Forbidden' });
    }
  });

  app.post('/api/users', authenticateToken, (req: any, res) => {
    const { username, password, role, inviter_id } = req.body;
    
    // Only admin and factory can create users
    if (req.user.role !== 'admin' && req.user.role !== 'factory') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Factory can only create suppliers
    if (req.user.role === 'factory' && role !== 'supplier') {
      return res.status(403).json({ error: 'Factories can only create suppliers' });
    }

    try {
      const hash = bcrypt.hashSync(password, 10);
      const factory_id = req.user.role === 'factory' ? req.user.id : null;
      const myInviteCode = generateInviteCode();
      
      // Factory and Supplier default to Agent level
      const initialLevel = (role === 'factory' || role === 'supplier') ? 'agent' : 'normal';
      
      const stmt = db.prepare('INSERT INTO users (username, password, role, factory_id, invite_code, inviter_id, level) VALUES (?, ?, ?, ?, ?, ?, ?)');
      const info = stmt.run(username, hash, role, factory_id, myInviteCode, inviter_id || null, initialLevel);
      res.json({ id: info.lastInsertRowid, username, role, invite_code: myInviteCode, level: initialLevel });
    } catch (error: any) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        res.status(400).json({ error: 'Username or Invite Code already exists' });
      } else {
        res.status(500).json({ error: error.message });
      }
    }
  });

  // Products
  app.get('/api/products', (req, res) => {
    const products = db.prepare('SELECT * FROM products ORDER BY created_at DESC').all() as any[];
    for (const p of products) {
      p.skus = db.prepare('SELECT * FROM product_skus WHERE product_id = ?').all(p.id);
      if (p.image_urls) {
        try {
          p.image_urls = JSON.parse(p.image_urls);
        } catch (e) {
          p.image_urls = [];
        }
      } else {
        p.image_urls = [];
      }
    }
    res.json(products);
  });

  app.post('/api/products', authenticateToken, (req: any, res) => {
    if (req.user.role !== 'supplier' && req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    const { name, description, category, price_original, price_member, price_agent, image_url, image_urls, size_chart_url, skus } = req.body;
    
    const insertProduct = db.transaction(() => {
      const stmt = db.prepare('INSERT INTO products (supplier_id, name, description, category, price_original, price_member, price_agent, image_url, image_urls, size_chart_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      const info = stmt.run(
        req.user.id, 
        name, 
        description || null, 
        category || null, 
        parseFloat(price_original) || 0, 
        parseFloat(price_member) || 0, 
        parseFloat(price_agent) || 0, 
        image_url || null, 
        image_urls ? JSON.stringify(image_urls) : null, 
        size_chart_url || null
      );
      const productId = info.lastInsertRowid;
      
      const skuStmt = db.prepare('INSERT INTO product_skus (product_id, size, stock) VALUES (?, ?, ?)');
      for (const sku of skus) {
        skuStmt.run(productId, sku.size, parseInt(sku.stock) || 0);
      }
      return productId;
    });

    try {
      const id = insertProduct();
      broadcast('data_updated', { type: 'product', action: 'create', id });
      res.json({ id });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/products/:id', authenticateToken, (req: any, res) => {
    if (req.user.role !== 'supplier' && req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    const { name, description, category, price_original, price_member, price_agent, image_url, image_urls, size_chart_url, skus } = req.body;
    
    const updateProduct = db.transaction(() => {
      db.prepare('UPDATE products SET name=?, description=?, category=?, price_original=?, price_member=?, price_agent=?, image_url=?, image_urls=?, size_chart_url=? WHERE id=?').run(
        name, 
        description || null, 
        category || null, 
        parseFloat(price_original) || 0, 
        parseFloat(price_member) || 0, 
        parseFloat(price_agent) || 0, 
        image_url || null, 
        image_urls ? JSON.stringify(image_urls) : null, 
        size_chart_url || null, 
        req.params.id
      );
      
      // Update SKUs (simple approach: delete and re-insert)
      db.prepare('DELETE FROM product_skus WHERE product_id=?').run(req.params.id);
      const skuStmt = db.prepare('INSERT INTO product_skus (product_id, size, stock) VALUES (?, ?, ?)');
      for (const sku of skus) {
        const stockVal = parseInt(sku.stock) || 0;
        skuStmt.run(req.params.id, sku.size, stockVal);
        if (stockVal < 5) {
          const productInfo = db.prepare('SELECT p.supplier_id, u.factory_id FROM products p JOIN users u ON p.supplier_id = u.id WHERE p.id = ?').get(req.params.id) as any;
          broadcast('inventory_low', { 
            productId: req.params.id, 
            productName: name, 
            size: sku.size, 
            stock: stockVal,
            supplierId: productInfo?.supplier_id,
            factoryId: productInfo?.factory_id
          });
        }
      }
    });

    try {
      updateProduct();
      broadcast('data_updated', { type: 'product', action: 'update', id: req.params.id });
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.delete('/api/products/:id', authenticateToken, (req: any, res) => {
    if (req.user.role !== 'supplier' && req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    try {
      db.prepare('DELETE FROM products WHERE id=?').run(req.params.id);
      broadcast('data_updated', { type: 'product', action: 'delete', id: req.params.id });
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Orders
  app.post('/api/orders', authenticateToken, (req: any, res) => {
    const { items, attachment_url } = req.body; // [{ product_id, sku_id, quantity, price }]
    
    try {
      const createOrder = db.transaction(() => {
        // Group items by supplier_id
        const itemsBySupplier = new Map<number, any[]>();
        
        for (const item of items) {
          const product = db.prepare('SELECT supplier_id FROM products WHERE id = ?').get(item.product_id) as any;
          if (!product) throw new Error(`Product not found: ${item.product_id}`);
          
          const sku = db.prepare('SELECT stock FROM product_skus WHERE id = ?').get(item.sku_id) as any;
          if (!sku || sku.stock < item.quantity) {
            throw new Error(`Insufficient stock for SKU ${item.sku_id}`);
          }
          
          if (!itemsBySupplier.has(product.supplier_id)) {
            itemsBySupplier.set(product.supplier_id, []);
          }
          itemsBySupplier.get(product.supplier_id)!.push(item);
        }

        const orderIds: number[] = [];

        // Create an order for each supplier
        for (const [supplierId, supplierItems] of itemsBySupplier.entries()) {
          let totalAmount = 0;
          for (const item of supplierItems) {
            totalAmount += item.price * item.quantity;
          }

          const orderStmt = db.prepare('INSERT INTO orders (buyer_id, total_amount, status, attachment_url) VALUES (?, ?, ?, ?)');
          const orderInfo = orderStmt.run(req.user.id, totalAmount, 'pending', attachment_url || null);
          const orderId = orderInfo.lastInsertRowid as number;

          const itemStmt = db.prepare('INSERT INTO order_items (order_id, product_id, sku_id, quantity, price) VALUES (?, ?, ?, ?, ?)');
          for (const item of supplierItems) {
            itemStmt.run(orderId, item.product_id, item.sku_id, item.quantity, item.price);
          }
          
          orderIds.push(orderId);
        }
        
        return orderIds;
      });

      const orderIds = createOrder();
      for (const orderId of orderIds) {
        broadcast('new_order', { orderId, buyerId: req.user.id });
      }
      res.json({ ids: orderIds });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.get('/api/orders', authenticateToken, (req: any, res) => {
    let orders: any[];
    if (req.user.role === 'admin') {
      orders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
    } else if (req.user.role === 'factory') {
      // Get orders containing products from suppliers belonging to this factory
      orders = db.prepare(`
        SELECT DISTINCT o.* FROM orders o
        JOIN order_items oi ON o.id = oi.order_id
        JOIN products p ON oi.product_id = p.id
        JOIN users u ON p.supplier_id = u.id
        WHERE u.factory_id = ?
        ORDER BY o.created_at DESC
      `).all(req.user.id);
    } else if (req.user.role === 'supplier') {
      // Get orders containing supplier\'s products
      orders = db.prepare(`
        SELECT DISTINCT o.* FROM orders o
        JOIN order_items oi ON o.id = oi.order_id
        JOIN products p ON oi.product_id = p.id
        WHERE p.supplier_id = ?
        ORDER BY o.created_at DESC
      `).all(req.user.id);
    } else {
      orders = db.prepare('SELECT * FROM orders WHERE buyer_id = ? ORDER BY created_at DESC').all(req.user.id);
    }

    for (const o of orders) {
      o.items = db.prepare(`
        SELECT oi.*, p.name, ps.size 
        FROM order_items oi
        JOIN products p ON oi.product_id = p.id
        JOIN product_skus ps ON oi.sku_id = ps.id
        WHERE oi.order_id = ?
      `).all(o.id);
    }
    res.json(orders);
  });

  app.put('/api/orders/:id/status', authenticateToken, (req: any, res) => {
    const { status, shipping_info } = req.body;
    const orderId = req.params.id;
    
    try {
      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
      if (!order) return res.status(404).json({ error: 'Order not found' });

      // Payment logic
      if (status === 'paid' && order.status === 'pending') {
        const payOrder = db.transaction(() => {
          const user = db.prepare('SELECT balance FROM users WHERE id = ?').get(order.buyer_id) as any;
          if (user.balance < order.total_amount) throw new Error('Insufficient balance');
          
          // Deduct balance
          db.prepare('UPDATE users SET balance = balance - ?, total_spent = total_spent + ? WHERE id = ?').run(order.total_amount, order.total_amount, order.buyer_id);
          
          // Deduct stock
          const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId) as any[];
          for (const item of items) {
            db.prepare('UPDATE product_skus SET stock = stock - ? WHERE id = ?').run(item.quantity, item.sku_id);
            const sku = db.prepare('SELECT stock, product_id, size FROM product_skus WHERE id = ?').get(item.sku_id) as any;
            if (sku.stock < 5) {
              const product = db.prepare('SELECT p.name, p.supplier_id, u.factory_id FROM products p JOIN users u ON p.supplier_id = u.id WHERE p.id = ?').get(sku.product_id) as any;
              broadcast('inventory_low', { 
                productId: sku.product_id, 
                productName: product.name, 
                size: sku.size, 
                stock: sku.stock,
                supplierId: product.supplier_id,
                factoryId: product.factory_id
              });
            }
          }

          // Add points (1 point per 10 currency)
          const pointsEarned = Math.floor(order.total_amount / 10);
          db.prepare('UPDATE users SET points = points + ? WHERE id = ?').run(pointsEarned, order.buyer_id);
          db.prepare('INSERT INTO points_history (user_id, points, type, order_id) VALUES (?, ?, ?, ?)').run(order.buyer_id, pointsEarned, 'earned', orderId);

          // Update order status
          db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, orderId);
        });
        payOrder();
        checkUserLevelUpgrade(order.buyer_id);
        broadcast('order_paid', { orderId });
      } else if (status === 'shipped') {
        if (req.user.role !== 'admin' && req.user.role !== 'supplier' && req.user.role !== 'factory') return res.status(403).json({ error: 'Forbidden' });
        db.prepare('UPDATE orders SET status = ?, shipping_info = ? WHERE id = ?').run(status, shipping_info, orderId);
      } else if (status === 'cancelled') {
        if (order.status !== 'pending') return res.status(400).json({ error: 'Can only cancel pending orders' });
        db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, orderId);
      } else if (status === 'completed') {
        db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, orderId);
      }

      broadcast('data_updated', { type: 'order', action: 'update', id: orderId });
      res.json({ success: true });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // Wallet & Recharge
  app.post('/api/wallet/recharge', authenticateToken, (req: any, res) => {
    const { amount, proof_url } = req.body;
    try {
      // Prevent duplicate pending recharge requests
      const existingPending = db.prepare('SELECT id FROM transactions WHERE user_id = ? AND type = \'recharge\' AND status = \'pending\'').get(req.user.id);
      if (existingPending) {
        return res.status(400).json({ error: '您已有一个待处理的充值申请，请勿重复提交。' });
      }

      const info = db.prepare('INSERT INTO transactions (user_id, amount, type, status, proof_url) VALUES (?, ?, ?, ?, ?)').run(
        req.user.id, amount, 'recharge', 'pending', proof_url
      );
      broadcast('recharge_request', { transactionId: info.lastInsertRowid, userId: req.user.id, amount });
      res.json({ id: info.lastInsertRowid });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/transactions', authenticateToken, (req: any, res) => {
    if (req.user.role === 'admin') {
      const txs = db.prepare('SELECT t.*, u.username FROM transactions t JOIN users u ON t.user_id = u.id ORDER BY t.created_at DESC').all();
      res.json(txs);
    } else {
      const txs = db.prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
      res.json(txs);
    }
  });

  app.put('/api/transactions/:id/status', authenticateToken, (req: any, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    const { status } = req.body;
    const txId = req.params.id;

    try {
      const processTx = db.transaction(() => {
        const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId) as any;
        if (!tx || tx.status !== 'pending') throw new Error('Invalid transaction');

        db.prepare('UPDATE transactions SET status = ? WHERE id = ?').run(status, txId);

        if (status === 'approved' && tx.type === 'recharge') {
          db.prepare('UPDATE users SET balance = balance + ?, total_recharge = total_recharge + ? WHERE id = ?').run(tx.amount, tx.amount, tx.user_id);
          checkUserLevelUpgrade(tx.user_id, tx.amount);
        }
      });
      processTx();
      broadcast('data_updated', { type: 'transaction', action: 'update', id: txId });
      res.json({ success: true });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.get('/api/statistics', authenticateToken, (req: any, res) => {
    const { type, supplier_id } = req.query; // type: 'daily' | 'monthly'
    const role = req.user.role;
    const userId = req.user.id;

    const dateFormat = type === 'monthly' ? '%Y-%m' : '%Y-%m-%d';
    let stats = [];

    try {
      if (role === 'seller' || role === 'normal') {
        // Buyer/Seller: Consumption stats
        stats = db.prepare(`
          SELECT strftime(?, created_at) as date, 
                 SUM(total_amount) as total_sales, 
                 COUNT(id) as order_count
          FROM orders
          WHERE buyer_id = ? AND status IN ('paid', 'shipped', 'completed')
          GROUP BY strftime(?, created_at)
          ORDER BY date DESC
        `).all(dateFormat, userId, dateFormat);
      } else if (role === 'supplier') {
        // Supplier: Sales stats for their products
        stats = db.prepare(`
          SELECT strftime(?, o.created_at) as date, 
                 SUM(oi.price * oi.quantity) as total_sales, 
                 COUNT(DISTINCT o.id) as order_count,
                 SUM(oi.quantity) as items_sold
          FROM orders o
          JOIN order_items oi ON o.id = oi.order_id
          JOIN products p ON oi.product_id = p.id
          WHERE p.supplier_id = ? AND o.status IN ('paid', 'shipped', 'completed')
          GROUP BY strftime(?, o.created_at)
          ORDER BY date DESC
        `).all(dateFormat, userId, dateFormat);
      } else if (role === 'factory') {
        // Factory: Stats for their suppliers' products
        let query = `
          SELECT strftime(?, o.created_at) as date, 
                 SUM(oi.price * oi.quantity) as total_sales, 
                 COUNT(DISTINCT o.id) as order_count,
                 SUM(oi.quantity) as items_sold
          FROM orders o
          JOIN order_items oi ON o.id = oi.order_id
          JOIN products p ON oi.product_id = p.id
          JOIN users u ON p.supplier_id = u.id
          WHERE u.factory_id = ? AND o.status IN ('paid', 'shipped', 'completed')
        `;
        const params: any[] = [dateFormat, userId];

        if (supplier_id) {
          query += ` AND p.supplier_id = ?`;
          params.push(supplier_id);
        }
        
        if (req.query.buyer_id) {
          query += ` AND o.buyer_id = ?`;
          params.push(req.query.buyer_id);
        }

        query += ` GROUP BY strftime(?, o.created_at) ORDER BY date DESC`;
        params.push(dateFormat);

        stats = db.prepare(query).all(...params);
      } else if (role === 'admin') {
        // Admin: Global stats
        stats = db.prepare(`
          SELECT strftime(?, created_at) as date, 
                 SUM(total_amount) as total_sales, 
                 COUNT(id) as order_count
          FROM orders
          WHERE status IN ('paid', 'shipped', 'completed')
          GROUP BY strftime(?, created_at)
          ORDER BY date DESC
        `).all(dateFormat, dateFormat);
      }

      res.json(stats);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/statistics/products', authenticateToken, (req: any, res) => {
    const { supplier_id, buyer_id } = req.query;
    const role = req.user.role;
    const userId = req.user.id;
    let stats = [];

    try {
      if (role === 'seller' || role === 'normal') {
        stats = db.prepare(`
          SELECT p.id, p.name, p.category, SUM(oi.quantity) as items_sold, SUM(oi.price * oi.quantity) as total_sales
          FROM order_items oi
          JOIN orders o ON oi.order_id = o.id
          JOIN products p ON oi.product_id = p.id
          WHERE o.buyer_id = ? AND o.status IN ('paid', 'shipped', 'completed')
          GROUP BY p.id
          ORDER BY total_sales DESC
        `).all(userId);
      } else if (role === 'supplier') {
        stats = db.prepare(`
          SELECT p.id, p.name, p.category, SUM(oi.quantity) as items_sold, SUM(oi.price * oi.quantity) as total_sales
          FROM order_items oi
          JOIN orders o ON oi.order_id = o.id
          JOIN products p ON oi.product_id = p.id
          WHERE p.supplier_id = ? AND o.status IN ('paid', 'shipped', 'completed')
          GROUP BY p.id
          ORDER BY total_sales DESC
        `).all(userId);
      } else if (role === 'factory') {
        let query = `
          SELECT p.id, p.name, p.category, SUM(oi.quantity) as items_sold, SUM(oi.price * oi.quantity) as total_sales
          FROM order_items oi
          JOIN orders o ON oi.order_id = o.id
          JOIN products p ON oi.product_id = p.id
          JOIN users u ON p.supplier_id = u.id
          WHERE u.factory_id = ? AND o.status IN ('paid', 'shipped', 'completed')
        `;
        const params: any[] = [userId];

        if (supplier_id) {
          query += ` AND p.supplier_id = ?`;
          params.push(supplier_id);
        }
        if (buyer_id) {
          query += ` AND o.buyer_id = ?`;
          params.push(buyer_id);
        }

        query += ` GROUP BY p.id ORDER BY total_sales DESC`;
        stats = db.prepare(query).all(...params);
      } else if (role === 'admin') {
        stats = db.prepare(`
          SELECT p.id, p.name, p.category, SUM(oi.quantity) as items_sold, SUM(oi.price * oi.quantity) as total_sales
          FROM order_items oi
          JOIN orders o ON oi.order_id = o.id
          JOIN products p ON oi.product_id = p.id
          WHERE o.status IN ('paid', 'shipped', 'completed')
          GROUP BY p.id
          ORDER BY total_sales DESC
        `).all();
      }
      res.json(stats);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/factory/buyers', authenticateToken, (req: any, res) => {
    if (req.user.role !== 'factory') return res.status(403).json({ error: 'Forbidden' });
    try {
      const buyers = db.prepare(`
        SELECT DISTINCT u.id, u.username
        FROM users u
        JOIN orders o ON u.id = o.buyer_id
        JOIN order_items oi ON o.id = oi.order_id
        JOIN products p ON oi.product_id = p.id
        JOIN users sup ON p.supplier_id = sup.id
        WHERE sup.factory_id = ? AND o.status IN ('paid', 'shipped', 'completed')
      `).all(req.user.id);
      res.json(buyers);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/statistics/reconciliation', authenticateToken, (req: any, res) => {
    const { supplier_id, buyer_id, type } = req.query; // type: 'daily' | 'monthly'
    const role = req.user.role;
    const userId = req.user.id;
    let orders = [];

    try {
      if (role === 'factory') {
        let query = `
          SELECT DISTINCT o.id, o.created_at, o.total_amount, o.status, o.attachment_url, u_buyer.username as buyer_name
          FROM orders o
          JOIN order_items oi ON o.id = oi.order_id
          JOIN products p ON oi.product_id = p.id
          JOIN users u_sup ON p.supplier_id = u_sup.id
          JOIN users u_buyer ON o.buyer_id = u_buyer.id
          WHERE u_sup.factory_id = ? AND o.status IN ('paid', 'shipped', 'completed')
        `;
        const params: any[] = [userId];

        if (supplier_id) {
          query += ` AND p.supplier_id = ?`;
          params.push(supplier_id);
        }
        if (buyer_id) {
          query += ` AND o.buyer_id = ?`;
          params.push(buyer_id);
        }

        query += ` ORDER BY o.created_at DESC`;
        orders = db.prepare(query).all(...params);
      } else if (role === 'supplier') {
        orders = db.prepare(`
          SELECT DISTINCT o.id, o.created_at, o.total_amount, o.status, o.attachment_url, u_buyer.username as buyer_name
          FROM orders o
          JOIN order_items oi ON o.id = oi.order_id
          JOIN products p ON oi.product_id = p.id
          JOIN users u_buyer ON o.buyer_id = u_buyer.id
          WHERE p.supplier_id = ? AND o.status IN ('paid', 'shipped', 'completed')
          ORDER BY o.created_at DESC
        `).all(userId);
      } else if (role === 'seller' || role === 'normal') {
        orders = db.prepare(`
          SELECT DISTINCT o.id, o.created_at, o.total_amount, o.status, o.attachment_url, u_buyer.username as buyer_name
          FROM orders o
          JOIN users u_buyer ON o.buyer_id = u_buyer.id
          WHERE o.buyer_id = ? AND o.status IN ('paid', 'shipped', 'completed')
          ORDER BY o.created_at DESC
        `).all(userId);
      } else if (role === 'admin') {
        orders = db.prepare(`
          SELECT DISTINCT o.id, o.created_at, o.total_amount, o.status, o.attachment_url, u_buyer.username as buyer_name
          FROM orders o
          JOIN users u_buyer ON o.buyer_id = u_buyer.id
          WHERE o.status IN ('paid', 'shipped', 'completed')
          ORDER BY o.created_at DESC
        `).all();
      }

      // Fetch items for each order
      for (const o of orders) {
        o.items = db.prepare(`
          SELECT oi.quantity, oi.price, p.name, ps.size 
          FROM order_items oi
          JOIN products p ON oi.product_id = p.id
          JOIN product_skus ps ON oi.sku_id = ps.id
          WHERE oi.order_id = ?
        `).all(o.id);
        
        // Calculate items_sold for the order
        o.items_sold = o.items.reduce((sum: number, item: any) => sum + item.quantity, 0);
      }

      res.json(orders);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Points
  app.get('/api/points', authenticateToken, (req: any, res) => {
    const history = db.prepare('SELECT * FROM points_history WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
    res.json(history);
  });

  // Invitations
  app.get('/api/invitations/stats', authenticateToken, (req: any, res) => {
    const stats = db.prepare(`
      SELECT 
        COUNT(DISTINCT u.id) as invited_count,
        COALESCE(SUM(oi.quantity), 0) as total_volume
      FROM users u
      LEFT JOIN orders o ON u.id = o.buyer_id AND o.status IN ('paid', 'shipped', 'completed')
      LEFT JOIN order_items oi ON o.id = oi.order_id
      WHERE u.inviter_id = ?
    `).get(req.user.id);
    
    res.json(stats);
  });

  app.get('/api/users/me/stats', authenticateToken, (req: any, res) => {
    const user = db.prepare('SELECT created_at, total_spent, total_recharge, level FROM users WHERE id = ?').get(req.user.id) as any;
    const inviteCount = db.prepare('SELECT COUNT(*) as count FROM users WHERE inviter_id = ?').get(req.user.id) as any;
    
    const volumeData = db.prepare(`
      SELECT oi.quantity, ps.size, p.category
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      JOIN product_skus ps ON oi.sku_id = ps.id
      JOIN products p ON oi.product_id = p.id
      WHERE (o.buyer_id = ? OR o.buyer_id IN (SELECT id FROM users WHERE inviter_id = ?))
      AND o.status IN ('paid', 'shipped', 'completed')
      AND p.category = '牛仔裤'
    `).all(req.user.id, req.user.id) as any[];

    let weightedVolume = 0;
    for (const item of volumeData) {
      const size = item.size.toUpperCase();
      const isLargeSize = size.includes('XL') || size.includes('XXL') || size.includes('XXXL') || /^[2-9]XL$/.test(size);
      weightedVolume += item.quantity * (isLargeSize ? 1.2 : 1);
    }

    const daysRegistered = Math.floor((Date.now() - new Date(user.created_at).getTime()) / (1000 * 60 * 60 * 24));

    res.json({
      days_registered: daysRegistered,
      total_spent: user.total_spent,
      total_recharge: user.total_recharge,
      invited_count: inviteCount.count,
      weighted_volume: weightedVolume,
      level: user.level
    });
  });

  // --- Logistics Bills ---
  app.post('/api/logistics-bills', authenticateToken, (req: any, res) => {
    if (req.user.role !== 'factory' && req.user.role !== 'supplier') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { buyer_id, amount, document_url } = req.body;
    try {
      const info = db.prepare('INSERT INTO logistics_bills (sender_id, buyer_id, amount, document_url) VALUES (?, ?, ?, ?)').run(
        req.user.id, buyer_id, amount, document_url
      );
      broadcast('logistics_bill_created', { billId: info.lastInsertRowid, buyerId: buyer_id });
      res.json({ success: true, id: info.lastInsertRowid });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.get('/api/logistics-bills', authenticateToken, (req: any, res) => {
    try {
      let bills;
      if (req.user.role === 'factory' || req.user.role === 'supplier') {
        bills = db.prepare(`
          SELECT lb.*, u.username as buyer_name 
          FROM logistics_bills lb 
          JOIN users u ON lb.buyer_id = u.id 
          WHERE lb.sender_id = ? 
          ORDER BY lb.created_at DESC
        `).all(req.user.id);
      } else {
        bills = db.prepare(`
          SELECT lb.*, u.username as sender_name 
          FROM logistics_bills lb 
          JOIN users u ON lb.sender_id = u.id 
          WHERE lb.buyer_id = ? 
          ORDER BY lb.created_at DESC
        `).all(req.user.id);
      }
      res.json(bills);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/logistics-bills/:id/pay', authenticateToken, (req: any, res) => {
    const billId = req.params.id;
    try {
      const processPayment = db.transaction(() => {
        const bill = db.prepare('SELECT * FROM logistics_bills WHERE id = ?').get(billId) as any;
        if (!bill) throw new Error('Bill not found');
        if (bill.buyer_id !== req.user.id) throw new Error('Forbidden');
        if (bill.status !== 'pending') throw new Error('Bill already paid');

        const user = db.prepare('SELECT balance FROM users WHERE id = ?').get(req.user.id) as any;
        if (user.balance < bill.amount) throw new Error('余额不足');

        db.prepare('UPDATE users SET balance = balance - ?, total_spent = total_spent + ? WHERE id = ?').run(bill.amount, bill.amount, req.user.id);
        db.prepare('UPDATE logistics_bills SET status = \'paid\', paid_at = CURRENT_TIMESTAMP WHERE id = ?').run(billId);
        
        // Add transaction record
        db.prepare('INSERT INTO transactions (user_id, amount, type, status) VALUES (?, ?, ?, ?)').run(req.user.id, bill.amount, 'payment', 'completed');
      });
      processPayment();
      broadcast('data_updated', { type: 'logistics_bill', action: 'update', id: billId });
      res.json({ success: true });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // --- Order Queries ---
  app.post('/api/orders/:id/queries', authenticateToken, (req: any, res) => {
    const orderId = req.params.id;
    const { content } = req.body;
    try {
      const order = db.prepare('SELECT buyer_id FROM orders WHERE id = ?').get(orderId) as any;
      if (!order) return res.status(404).json({ error: 'Order not found' });
      if (order.buyer_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });

      const info = db.prepare('INSERT INTO order_queries (order_id, buyer_id, content) VALUES (?, ?, ?)').run(orderId, req.user.id, content);
      
      // Notify supplier/factory
      const supplierId = db.prepare(`
        SELECT p.supplier_id 
        FROM order_items oi 
        JOIN products p ON oi.product_id = p.id 
        WHERE oi.order_id = ? LIMIT 1
      `).get(orderId) as any;
      
      if (supplierId) {
        broadcast('order_query_created', { queryId: info.lastInsertRowid, supplierId: supplierId.supplier_id, orderId });
      }

      res.json({ success: true, id: info.lastInsertRowid });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.get('/api/order-queries', authenticateToken, (req: any, res) => {
    try {
      let queries;
      if (req.user.role === 'factory') {
        queries = db.prepare(`
          SELECT oq.*, u.username as buyer_name, p.supplier_id
          FROM order_queries oq
          JOIN users u ON oq.buyer_id = u.id
          JOIN order_items oi ON oq.order_id = oi.order_id
          JOIN products p ON oi.product_id = p.id
          JOIN users u_sup ON p.supplier_id = u_sup.id
          WHERE u_sup.factory_id = ?
          GROUP BY oq.id
          ORDER BY oq.created_at DESC
        `).all(req.user.id);
      } else if (req.user.role === 'supplier') {
        queries = db.prepare(`
          SELECT oq.*, u.username as buyer_name 
          FROM order_queries oq
          JOIN users u ON oq.buyer_id = u.id
          JOIN order_items oi ON oq.order_id = oi.order_id
          JOIN products p ON oi.product_id = p.id
          WHERE p.supplier_id = ?
          GROUP BY oq.id
          ORDER BY oq.created_at DESC
        `).all(req.user.id);
      } else {
        queries = db.prepare(`
          SELECT oq.*, u.username as buyer_name 
          FROM order_queries oq
          JOIN users u ON oq.buyer_id = u.id
          WHERE oq.buyer_id = ?
          ORDER BY oq.created_at DESC
        `).all(req.user.id);
      }
      res.json(queries);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/order-queries/:id/reply', authenticateToken, (req: any, res) => {
    const queryId = req.params.id;
    const { reply } = req.body;
    try {
      if (req.user.role !== 'factory' && req.user.role !== 'supplier') {
        return res.status(403).json({ error: 'Forbidden' });
      }
      db.prepare('UPDATE order_queries SET reply = ? WHERE id = ?').run(reply, queryId);
      broadcast('data_updated', { type: 'order_query', action: 'reply', id: queryId });
      res.json({ success: true });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.post('/api/order-queries/:id/resolve', authenticateToken, (req: any, res) => {
    const queryId = req.params.id;
    try {
      if (req.user.role !== 'factory' && req.user.role !== 'supplier') {
        return res.status(403).json({ error: 'Forbidden' });
      }
      db.prepare('UPDATE order_queries SET status = \'resolved\' WHERE id = ?').run(queryId);
      broadcast('data_updated', { type: 'order_query', action: 'resolve', id: queryId });
      res.json({ success: true });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // Auto-deduct logistics bills after 48 hours
  setInterval(() => {
    try {
      const pendingBills = db.prepare(`
        SELECT * FROM logistics_bills 
        WHERE status = 'pending' AND created_at <= datetime('now', '-48 hours')
      `).all() as any[];

      for (const bill of pendingBills) {
        const processAutoPayment = db.transaction(() => {
          db.prepare('UPDATE users SET balance = balance - ?, total_spent = total_spent + ? WHERE id = ?').run(bill.amount, bill.amount, bill.buyer_id);
          db.prepare('UPDATE logistics_bills SET status = \'auto_paid\', paid_at = CURRENT_TIMESTAMP WHERE id = ?').run(bill.id);
          db.prepare('INSERT INTO transactions (user_id, amount, type, status) VALUES (?, ?, ?, ?)').run(bill.buyer_id, bill.amount, 'payment', 'completed');
        });
        processAutoPayment();
        broadcast('data_updated', { type: 'logistics_bill', action: 'auto_paid', id: bill.id });
      }
    } catch (e) {
      console.error('Auto-deduct error:', e);
    }
  }, 60 * 1000); // Check every minute

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  // Attach WebSocket server to HTTP server
  server.on('upgrade', (request, socket, head) => {
    if (request.url === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });
}

startServer();

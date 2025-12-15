/**
 * Database setup and connection for Sonic POS System
 * Uses SQLite for data storage
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

class Database {
  constructor() {
    this.db = null;
  }

  /**
   * Initialize database connection
   * @returns {Promise<void>}
   */
  async initialize() {
    return new Promise((resolve, reject) => {
      // Get user data path for Electron app
      let userDataPath;
      try {
        const { app } = require('electron');
        userDataPath = path.join(__dirname, '../data');
      } catch (e) {
        // Not in Electron environment, use local data folder
        userDataPath = path.join(__dirname, '../data');
      }
      
      // Ensure data directory exists
      if (!fs.existsSync(userDataPath)) {
        fs.mkdirSync(userDataPath, { recursive: true });
      }
      
      const dbPath = path.join(userDataPath, 'sonic_pos.db');

      this.db = new sqlite3.Database(dbPath, (err) => {
        if (err) {
          console.error('Error opening database:', err);
          reject(err);
          return;
        }
        console.log('Connected to SQLite database:', dbPath);
        this.createTables()
          .then(() => resolve())
          .catch((err) => reject(err));
      });
    });
  }

  /**
   * Create database tables
   * @returns {Promise<void>}
   */
  async createTables() {
    return new Promise((resolve, reject) => {
      const queries = [
        // Products table
        `CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          price REAL NOT NULL,
          description TEXT,
          quantity INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'in_stock',
          createdAt TEXT DEFAULT (datetime('now')),
          updatedAt TEXT DEFAULT (datetime('now'))
        )`,
        
        // Carts table
        `CREATE TABLE IF NOT EXISTS carts (
          id TEXT PRIMARY KEY,
          subtotal REAL NOT NULL DEFAULT 0,
          total REAL NOT NULL DEFAULT 0,
          createdAt TEXT DEFAULT (datetime('now')),
          updatedAt TEXT DEFAULT (datetime('now'))
        )`,
        
        // Cart items table
        `CREATE TABLE IF NOT EXISTS cart_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          cartId TEXT NOT NULL,
          productId TEXT NOT NULL,
          name TEXT NOT NULL,
          quantity INTEGER NOT NULL,
          unitPrice REAL NOT NULL,
          totalPrice REAL NOT NULL,
          FOREIGN KEY (cartId) REFERENCES carts(id) ON DELETE CASCADE,
          FOREIGN KEY (productId) REFERENCES products(id)
        )`,
        
        // Sales table
        `CREATE TABLE IF NOT EXISTS sales (
          id TEXT PRIMARY KEY,
          cartId TEXT NOT NULL,
          customerName TEXT,
          subtotal REAL NOT NULL,
          tax REAL NOT NULL DEFAULT 0,
          total REAL NOT NULL,
          paymentMethod TEXT DEFAULT 'cash',
          status TEXT DEFAULT 'completed',
          createdAt TEXT DEFAULT (datetime('now')),
          updatedAt TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (cartId) REFERENCES carts(id)
        )`,
        
        // Sale items table
        `CREATE TABLE IF NOT EXISTS sale_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          saleId TEXT NOT NULL,
          productId TEXT NOT NULL,
          name TEXT NOT NULL,
          quantity INTEGER NOT NULL,
          unitPrice REAL NOT NULL,
          totalPrice REAL NOT NULL,
          returnedQuantity INTEGER DEFAULT 0,
          FOREIGN KEY (saleId) REFERENCES sales(id),
          FOREIGN KEY (productId) REFERENCES products(id)
        )`,
        
        // Sale returns table
        `CREATE TABLE IF NOT EXISTS sale_returns (
          id TEXT PRIMARY KEY,
          saleId TEXT NOT NULL,
          reason TEXT,
          returnType TEXT DEFAULT 'return',
          originalTotal REAL NOT NULL,
          adjustedTotal REAL NOT NULL,
          refundAmount REAL DEFAULT 0,
          createdAt TEXT DEFAULT (datetime('now')),
          FOREIGN KEY (saleId) REFERENCES sales(id)
        )`,
        
        // Sale return items table
        `CREATE TABLE IF NOT EXISTS sale_return_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          returnId TEXT NOT NULL,
          saleItemId INTEGER NOT NULL,
          productId TEXT NOT NULL,
          name TEXT NOT NULL,
          quantity INTEGER NOT NULL,
          unitPrice REAL NOT NULL,
          totalPrice REAL NOT NULL,
          FOREIGN KEY (returnId) REFERENCES sale_returns(id),
          FOREIGN KEY (saleItemId) REFERENCES sale_items(id),
          FOREIGN KEY (productId) REFERENCES products(id)
        )`
      ];

      let completed = 0;
      queries.forEach((query) => {
        this.db.run(query, (err) => {
          if (err) {
            console.error('Error creating table:', err);
            reject(err);
            return;
          }
          completed++;
          if (completed === queries.length) {
            console.log('Database tables created successfully');
            resolve();
          }
        });
      });
    });
  }

  /**
   * Get database instance
   * @returns {sqlite3.Database}
   */
  getDb() {
    if (!this.db) {
      throw new Error('Database not initialized. Call initialize() first.');
    }
    return this.db;
  }

  /**
   * Close database connection
   * @returns {Promise<void>}
   */
  async close() {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        resolve();
        return;
      }
      this.db.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        console.log('Database connection closed');
        resolve();
      });
    });
  }

  /**
   * Execute a query with promise
   * @param {string} query - SQL query
   * @param {Array} params - Query parameters
   * @returns {Promise<sqlite3.RunResult>}
   */
  run(query, params = []) {
    return new Promise((resolve, reject) => {
      this.getDb().run(query, params, function(err) {
        if (err) {
          reject(err);
          return;
        }
        resolve({ lastID: this.lastID, changes: this.changes });
      });
    });
  }

  /**
   * Get a single row
   * @param {string} query - SQL query
   * @param {Array} params - Query parameters
   * @returns {Promise<Object|null>}
   */
  get(query, params = []) {
    return new Promise((resolve, reject) => {
      this.getDb().get(query, params, (err, row) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(row || null);
      });
    });
  }

  /**
   * Get multiple rows
   * @param {string} query - SQL query
   * @param {Array} params - Query parameters
   * @returns {Promise<Array>}
   */
  all(query, params = []) {
    return new Promise((resolve, reject) => {
      this.getDb().all(query, params, (err, rows) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(rows || []);
      });
    });
  }
}

// Create singleton instance
const database = new Database();

module.exports = database;
